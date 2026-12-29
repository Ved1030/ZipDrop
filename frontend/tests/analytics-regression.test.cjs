/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS Node test harness and isolated TypeScript modules. */
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const root = join(__dirname, '..');
function loadModule(file, globals = {}, dependencies = {}) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(join(root, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 },
  }).outputText;
  vm.runInNewContext(code, { exports, URL, ...globals, require: name => {
    assert.ok(name in dependencies, `Unexpected dependency: ${name}`);
    return dependencies[name];
  } });
  return exports;
}
const analytics = loadModule('lib/analytics.ts');
const bootstrap = analytics.googleAnalyticsBootstrap();

function browser(url = 'https://www.getzipdrop.com/', referrer = '') {
  const location = new URL(url);
  const listeners = {};
  const pending = [];
  const values = new Map();
  const window = {
    URL, location, document: { referrer, addEventListener: (name, listener) => { (listeners['document:' + name] ??= []).push(listener); } },
    localStorage: { getItem: key => values.get(key) ?? null },
    addEventListener: (name, listener) => { (listeners[name] ??= []).push(listener); },
    queueMicrotask: callback => pending.push(callback),
    history: {},
  };
  for (const method of ['pushState', 'replaceState']) {
    window.history[method] = function (state, title, next) {
      assert.equal(this, window.history);
      if (next != null) location.href = new URL(next, location.href).href;
      return state;
    };
  }
  window.window = window;
  const context = vm.createContext(window);
  const initialize = () => vm.runInContext(bootstrap, context);
  initialize();
  const flush = () => { while (pending.length) pending.shift()(); };
  return { window, initialize, listeners, flush };
}

test('Google commands use Arguments, including initialization and custom events', () => {
  const { window } = browser();
  window.gtag('event', 'tool_open', { tool_category: 'PDF Tools' });
  assert.deepEqual(Array.from(window.dataLayer, command => command[0]), ['js', 'set', 'config', 'event', 'event']);
  assert.equal(window.dataLayer[2][1], 'G-N4017QP0HN');
  assert.equal(window.dataLayer[2][2].send_page_view, false);
  for (const command of window.dataLayer) {
    assert.equal(Array.isArray(command), false);
    assert.equal(Object.prototype.toString.call(command), '[object Arguments]');
  }
});

test('initialization is idempotent and does not wrap history twice', () => {
  const { window, initialize, listeners } = browser();
  const push = window.history.pushState;
  initialize();
  initialize();
  assert.equal(window.dataLayer.length, 4);
  assert.equal(window.history.pushState, push);
  assert.equal(listeners.popstate.length, 1);
  assert.equal(listeners['document:click'].length, 1);
});

test('only the canonical production hostname can initialize or send', () => {
  for (const host of ['localhost', 'getzipdrop.com', 'zipdrop.getzipdrop.workers.dev', 'preview.example.com']) {
    assert.equal(browser(`https://${host}/`).window.dataLayer, undefined);
  }
  const { window } = browser();
  window.location.hostname = 'localhost';
  window.gtag('event', 'tool_open');
  assert.equal(window.dataLayer.length, 4);
});

test('sensitive queries, paths and referrers are stripped; reporting parameters remain', () => {
  const raw = 'https://www.getzipdrop.com/image-tools/editor?fileUrl=https%3A%2F%2Fapi.getzipdrop.com%2Fdownload%2FTEST%2F0&filename=fixture.jpg&code=TEST&transfer=test-transfer&session=test-session&type=image&tool=crop&utm_source=test#fixture';
  const expected = 'https://www.getzipdrop.com/image-tools/editor?type=image&tool=crop&utm_source=test';
  assert.equal(analytics.sanitizeAnalyticsUrl(raw), expected);
  const { window } = browser(raw, 'https://www.getzipdrop.com/editor?code=TEST&type=word');
  assert.equal(window.dataLayer.at(-1)[2].page_location, expected);
  assert.equal(window.dataLayer.at(-1)[2].page_referrer, 'https://www.getzipdrop.com/editor?type=word');
  for (const key of ['file_url', 'FileName', 'shareCode', 'sessionId', 'transfer_id', 'downloadUrl', 'attachmentName', 'documentId', 'token', 'password']) {
    assert.equal(analytics.sanitizeAnalyticsUrl(`/editor?${key}=fixture&type=pdf`), '/editor?type=pdf');
  }
  assert.equal(analytics.sanitizeAnalyticsUrl('/download/TEST/0?filename=fixture.pdf'), '/download/[redacted]/0');
  assert.equal(analytics.sanitizeAnalyticsUrl('/collaboration/test-session'), '/collaboration/[redacted]');
});

test('direct gtag URL overrides and both custom-event helpers retain filtering', () => {
  const { window } = browser();
  window.gtag('event', 'file_downloaded', { page_location: 'https://www.getzipdrop.com/editor?code=TEST&type=pdf', link_url: 'https://api.getzipdrop.com/download/TEST/0?filename=fixture.pdf' });
  assert.equal(window.dataLayer.at(-1)[2].page_location, 'https://www.getzipdrop.com/editor?type=pdf');
  assert.equal(window.dataLayer.at(-1)[2].link_url, 'https://api.getzipdrop.com/download/[redacted]/0');
  const legacy = loadModule('lib/analytics.ts', { window });
  const current = loadModule('utils/analytics.ts', { window }, { '@/lib/analytics': legacy });
  const params = { fileUrl: 'fixture', filename: 'fixture.pdf', code: 'TEST', transfer: 'test', session: 'test', token: 'test', type: 'pdf', tool: 'merge', tool_name: 'Merge PDF' };
  legacy.track('tool_open', params);
  current.trackEvent('tool_open', params);
  const commands = window.dataLayer.filter(command => command[0] === 'event').slice(-2);
  assert.equal(commands.length, 2);
  for (const command of commands) {
    for (const key of ['fileUrl', 'filename', 'code', 'transfer', 'session', 'token']) assert.equal(command[2][key], undefined);
    assert.equal(command[2].type, 'pdf');
    assert.equal(command[2].tool, 'merge');
    assert.equal(command[2].tool_name, 'Merge PDF');
    assert.equal(Object.prototype.toString.call(command), '[object Arguments]');
  }
});

test('manual history pageviews are deduplicated and automatic pageviews stay disabled', () => {
  const { window, listeners, flush } = browser();
  const state = { route: 'tool' };
  assert.equal(window.history.pushState(state, '', '/pdf/organize'), state);
  flush();
  window.history.replaceState(null, '', '/pdf/organize');
  window.history.replaceState(null, '', '/pdf/organize?session=test');
  flush();
  window.history.pushState(null, '', '/blog/best-file-sharing-website');
  flush();
  window.location.href = 'https://www.getzipdrop.com/';
  listeners.popstate[0]();
  flush();
  const configs = window.dataLayer.filter(command => command[0] === 'config');
  assert.equal(configs.length, 1);
  assert.equal(configs[0][2].send_page_view, false);
  const views = window.dataLayer.filter(command => command[0] === 'event' && command[1] === 'page_view');
  assert.equal(views.length, 4);
  assert.equal(views[2][2].page_referrer, 'https://www.getzipdrop.com/pdf/organize');
  assert.equal(views[3][2].page_referrer, 'https://www.getzipdrop.com/blog/best-file-sharing-website');
});

test('same-tick push/replace changes and fragment links do not duplicate pageviews', () => {
  const { window, flush } = browser();
  window.history.pushState(null, '', '/editor?type=word');
  window.history.replaceState(null, '', '/editor?type=word&session=test');
  flush();
  window.history.pushState(null, '', '/editor?type=word&session=test#heading');
  flush();
  assert.equal(window.dataLayer.filter(command => command[0] === 'event' && command[1] === 'page_view').length, 2);
  window.gtag('event', 'tool_open');
  assert.equal(window.dataLayer.at(-1).length, 3);
  assert.equal(window.dataLayer.at(-1)[2].page_location, 'https://www.getzipdrop.com/editor?type=word');
});

test('manual outbound/download captures preserve names without user content or file paths', () => {
  const { window, listeners } = browser();
  const click = (href, options = {}) => {
    const link = { href, closest: () => options.editable ? {} : null };
    listeners['document:click'][0]({ defaultPrevented: !!options.prevented, target: { closest: () => link } });
  };
  click('https://example.com/fixture.pdf?code=TEST&filename=fixture.pdf');
  const commands = window.dataLayer.filter(command => command[0] === 'event').slice(1);
  assert.deepEqual(Array.from(commands, command => command[1]), ['click', 'file_download']);
  assert.equal(commands[0][2].link_url, 'https://example.com/');
  assert.equal(commands[1][2].file_extension, 'pdf');
  assert.equal(commands[1][2].file_name, undefined);
  assert.equal(commands[1][2].link_url, undefined);
  assert.doesNotMatch(JSON.stringify(commands), /fixture|TEST/);
  const before = window.dataLayer.length;
  click('https://example.com/fixture.pdf', { editable: true });
  click('https://example.com/fixture.pdf', { prevented: true });
  click('https://api.getzipdrop.com/download/TEST/0?filename=fixture.pdf');
  click('mailto:fixture@example.com');
  assert.equal(window.dataLayer.length, before);
});

test('all static page routes share valid initialization; refresh has a fresh initialization', () => {
  const routes = [];
  function visit(directory, segments = []) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory() && !entry.name.startsWith('[')) visit(join(directory, entry.name), [...segments, entry.name]);
      else if (entry.name === 'page.tsx') routes.push('/' + segments.filter(part => !part.startsWith('(')).join('/'));
    }
  }
  visit(join(root, 'app'));
  assert.ok(routes.length > 50);
  for (const route of [...routes, '/blog/best-file-sharing-website']) {
    for (let load = 0; load < 2; load++) {
      const { window } = browser('https://www.getzipdrop.com' + route);
      assert.equal(window.dataLayer.at(-1)[2].page_location, 'https://www.getzipdrop.com' + route);
      assert.equal(window.dataLayer.length, 4);
    }
  }
});

test('analytics loads after hydration without waiting for idle, once in the shared root', () => {
  const layout = readFileSync(join(root, 'app/layout.tsx'), 'utf8');
  assert.equal((layout.match(/id="google-analytics"/g) || []).length, 1);
  assert.equal((layout.match(/googletagmanager\.com\/gtag\/js\?id=G-N4017QP0HN/g) || []).length, 1);
  assert.match(layout, /src="https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-N4017QP0HN"\s+strategy="afterInteractive"/);
  assert.match(layout, /id="google-analytics" strategy="afterInteractive"/);
});

// Opt-in integration check: run the real Google SDK in an isolated browser.
// Collection requests are intercepted locally, never submitted to the property.
test('Google SDK pageviews, event counts and privacy end-to-end', {
  skip: process.env.ZIPDROP_ANALYTICS_BROWSER_TEST !== '1', timeout: 90000,
}, async () => {
  const { chromium } = require('playwright');
  const response = await fetch('https://www.googletagmanager.com/gtag/js?id=G-N4017QP0HN');
  assert.equal(response.status, 200);
  const sdk = await response.text();
  assert.doesNotMatch(sdk, /"function":"__ccd_em_page_view"[^}]*"vtp_historyEvents":true/, 'Disable automatic history pageviews in the GA web stream before deploying manual pageviews.');
  assert.doesNotMatch(sdk, /"function":"__ccd_em_(?:outbound_click|download)"/, 'Disable automatic outbound clicks and downloads before deploying sanitized captures.');
  const instance = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const context = await instance.newContext({ serviceWorkers: 'block' });
    const collected = [];
    const diagnostics = [];
    await context.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url());
      if (url.hostname === 'www.googletagmanager.com' && url.pathname === '/gtag/js') {
        await route.fulfill({ contentType: 'application/javascript', body: sdk });
      } else if ((url.hostname.endsWith('google-analytics.com') || url.hostname === 'analytics.google.com') && url.pathname.endsWith('/g/collect')) {
        const lines = (request.postData() || '').split('\n');
        for (const line of lines) {
          const parameters = new URLSearchParams(url.search);
          for (const [key, value] of new URLSearchParams(line)) parameters.set(key, value);
          collected.push(Object.fromEntries(parameters));
        }
        await route.fulfill({ status: 204 });
      } else if (url.pathname.endsWith('/g/collect')) {
        // Acknowledge ancillary Google transports without submitting them.
        await route.fulfill({ status: 204 });
      } else if (url.hostname === 'www.getzipdrop.com') {
        await route.fulfill({ contentType: 'text/html', body: `<!doctype html><title>Analytics regression</title><script>${bootstrap}</script><script async src="https://www.googletagmanager.com/gtag/js?id=G-N4017QP0HN"></script><main>Isolated analytics test</main>` });
      } else if (url.hostname === 'api.getzipdrop.com' && url.pathname.startsWith('/download/')) {
        await route.fulfill({ contentType: 'application/pdf', headers: { 'Content-Disposition': 'attachment; filename=fixture.pdf' }, body: '%PDF-1.4\n%%EOF' });
      } else {
        diagnostics.push('Blocked: ' + url.origin + url.pathname);
        await route.abort();
      }
    });
    const page = await context.newPage();
    page.on('pageerror', error => diagnostics.push(error.message));
    const views = () => collected.filter(event => event.en === 'page_view');
    const waitFor = async condition => {
      const until = Date.now() + 10000;
      while (!condition() && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 100));
      assert.ok(condition(), JSON.stringify({ events: collected.map(event => ({ event: event.en, location: event.dl, link: event['ep.link_url'] })), diagnostics }));
    };
    await page.goto('https://www.getzipdrop.com/?fileUrl=https%3A%2F%2Fapi.getzipdrop.com%2Fdownload%2FTEST%2F0&filename=fixture.pdf&code=TEST&transfer=test-transfer&session=test-session');
    await waitFor(() => views().length >= 1);
    assert.equal(views().length, 1);
    assert.equal(views()[0].dl, 'https://www.getzipdrop.com/');
    assert.equal(views()[0]._ss, '1', 'Google SDK starts the session');
    assert.equal(views()[0]._fv, '1', 'Google SDK marks the first visit');
    for (const path of ['/pdf/organize', '/blog/best-file-sharing-website', '/editor?type=word&session=test-session&filename=fixture.pdf&code=TEST']) {
      const before = views().length;
      await page.evaluate(path => history.pushState({}, '', path), path);
      await waitFor(() => views().length > before);
      await new Promise(resolve => setTimeout(resolve, 1200));
      assert.equal(views().length, before + 1);
      assert.equal(views().at(-1).dl, analytics.sanitizeAnalyticsUrl('https://www.getzipdrop.com' + path));
    }
    await page.evaluate(() => {
      // Both entries are used by the existing utils/analytics.ts event helper.
      window.gtag('event', 'tool_open', { tool_category: 'PDF Tools' });
      window.dataLayer.push({ event: 'tool_open', tool_category: 'PDF Tools' });
    });
    await waitFor(() => collected.some(event => event.en === 'tool_open'));
    assert.ok(collected.every(event => event.tid === 'G-N4017QP0HN'));
    await page.reload();
    await waitFor(() => views().length === 5);
    assert.equal(views().length, 5);
    assert.equal(collected.filter(event => event.en === 'tool_open').length, 1);
    await page.evaluate(() => {
      history.replaceState({}, '', '/editor?type=word&session=another-session&code=NEXT');
      window.gtag('event', 'file_downloaded', {
        filename: 'fixture.pdf', code: 'TEST', session: 'test-session',
        link_url: 'https://api.getzipdrop.com/download/TEST/0?filename=fixture.pdf',
      });
    });
    await waitFor(() => collected.some(event => event.en === 'file_downloaded'));
    assert.equal(views().length, 5, 'Sensitive-only URL changes are not navigations.');
    await page.evaluate(() => {
      const link = document.createElement('a');
      link.textContent = 'Download fixture';
      link.href = 'https://api.getzipdrop.com/download/TEST/0?filename=fixture.pdf';
      link.download = 'fixture.pdf';
      document.body.appendChild(link);
    });
    await page.getByRole('link', { name: 'Download fixture' }).click();
    await page.evaluate(() => {
      const link = document.createElement('a');
      link.textContent = 'Download external fixture';
      link.href = 'https://example.com/fixture.pdf?code=TEST&filename=fixture.pdf';
      link.target = '_blank';
      document.body.appendChild(link);
    });
    await page.getByRole('link', { name: 'Download external fixture' }).click();
    await waitFor(() => collected.some(event => event.en === 'click' || event.en === 'file_download'));
    await waitFor(() => collected.some(event => event.en === 'file_download'));
    assert.equal(collected.filter(event => event.en === 'click').length, 1);
    assert.equal(collected.filter(event => event.en === 'file_download').length, 1);
    assert.ok(collected.some(event => Number(event._et) > 0), 'SDK engagement timing remains active.');
    for (const event of collected) {
      for (const value of Object.values(event)) assert.doesNotMatch(value, /test-session|another-session|fixture\.pdf|\/download\/TEST/);
    }
    // This release gate also checks still-enabled vendor form autocapture.
    // Do not weaken this assertion when the SDK bypasses the sanitized sender.
    await page.evaluate(() => {
      const form = document.createElement('form');
      form.action = location.href;
      form.innerHTML = '<input aria-label="Fixture form input" name="fixture_input"><button>Submit fixture</button>';
      form.onsubmit = event => event.preventDefault();
      document.body.appendChild(form);
    });
    await page.getByLabel('Fixture form input').fill('fixture');
    await page.getByRole('button', { name: 'Submit fixture' }).click();
    await waitFor(() => collected.some(event => event.en === 'form_start'));
    console.log('Automatic-event URL verification:', JSON.stringify(collected.filter(event => /^(click|file_download|form_start|form_submit)$/.test(event.en)).map(event => ({ event: event.en, link: event['ep.link_url'], destination: event['ep.form_destination'], filename: event['ep.file_name'] }))));
    for (const event of collected) {
      for (const value of Object.values(event)) assert.doesNotMatch(value, /test-session|another-session|fixture\.pdf|\/download\/TEST/);
    }
    console.log('Intercepted Google SDK collection events (not sent):', JSON.stringify(collected.map(event => ({ event: event.en, location: event.dl, measurementId: event.tid }))));
  } finally {
    await instance.close();
  }
});
