type Params = Record<string, string | number | boolean>;

// Self-contained so the initial tag can use the same URL rules before hydration.
export function sanitizeAnalyticsUrl(raw: string): string {
  try {
    const url = new URL(raw, "https://www.getzipdrop.com");
    for (const key of [...url.searchParams.keys()]) {
      const normalized = key.toLowerCase().replace(/[-_]/g, "");
      const value = url.searchParams.get(key) || "";
      let decoded = value;
      try { decoded = decodeURIComponent(value); } catch { /* retain the parsed value */ }
      if (/^(?:file(?:url|uri|name|id|link|path)|download(?:url|uri|name|id|link|path)?|source(?:url|uri|link)|attachment(?:url|name|id)|document(?:url|name|id)|share(?:code|id|url|link)?|code|transfer(?:id)?|session(?:id)?|url|uri|name|token|secret|key|password)$/.test(normalized)
        || /(?:https?:|blob:|data:|\/(?:api\/)?download(?:-|\/))/i.test(decoded)) {
        url.searchParams.delete(key);
      }
    }
    url.pathname = url.pathname.replace(/\/(download(?:-zip|-e2ee)?|receive(?:-e2ee|-text-e2ee)?|share|s|r)\/[^/]+/gi, "/$1/[redacted]")
      .replace(/\/collaboration\/[^/]+/i, "/collaboration/[redacted]");
    url.hash = "";
    url.username = "";
    url.password = "";
    return raw.startsWith("/") ? url.pathname + url.search : url.href;
  } catch { return ""; }
}

export function sanitizeAnalyticsParams<T extends Record<string, string | number | boolean | undefined>>(params: T, cleanUrl = sanitizeAnalyticsUrl) {
  const result: Record<string, string | number | boolean | undefined> = {};
  for (const [key, value] of Object.entries(params)) {
    if (/^(?:file_?url|file_?name|share_?code|code|transfer|session|password|secret|token)$/i.test(key)) continue;
    result[key] = typeof value === "string"
      ? value.replace(/https?:\/\/[^\s<>"']+/gi, url => cleanUrl(url))
      : value;
    if (typeof value === "string" && /^(?:page_(?:location|path|referrer)|link_url|video_url|form_destination)$/i.test(key) && /^(?:https?:|\/)/i.test(value)) {
      result[key] = cleanUrl(value);
    }
  }
  return result;
}

export function googleAnalyticsBootstrap(): string {
  return `if (window.location.hostname === 'www.getzipdrop.com' && !window.__zipdropAnalyticsInitialized) {
    window.__zipdropAnalyticsInitialized = true;
    const cleanUrl = ${sanitizeAnalyticsUrl.toString()};
    const cleanParams = ${sanitizeAnalyticsParams.toString()};
    window.dataLayer = window.dataLayer || [];
    let referrer = document.referrer ? cleanUrl(document.referrer) : '';
    const context = () => ({page_location: cleanUrl(location.href), page_path: cleanUrl(location.pathname + location.search), page_referrer: referrer});
    window.gtag = function() {
      if (location.hostname !== 'www.getzipdrop.com') return;
      if (arguments[0] === 'config' || arguments[0] === 'event') {
        arguments[2] = cleanParams({...(arguments[0] === 'event' ? context() : {}), ...(arguments[2] || {})}, cleanUrl);
        if (arguments.length < 3) arguments.length = 3;
      } else if (arguments[0] === 'set' && typeof arguments[1] === 'object') {
        arguments[1] = cleanParams(arguments[1], cleanUrl);
      }
      // Google distinguishes Arguments commands from plain data-layer arrays.
      window.dataLayer.push(arguments);
    };
    let previous = cleanUrl(location.href);
    const update = () => {
      const current = cleanUrl(location.href);
      if (current === previous) return;
      referrer = previous;
      previous = current;
      window.gtag('set', context());
      window.gtag('event', 'page_view', context());
    };
    let queued = false;
    const schedule = () => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => { queued = false; update(); });
    };
    for (const method of ['pushState', 'replaceState']) {
      const original = history[method];
      history[method] = function(...args) { const result = original.apply(this, args); schedule(); return result; };
    }
    window.addEventListener('popstate', schedule);
    // Automatic outbound/download measurement must stay disabled in GA Admin.
    // Do not collect user document links, link text or destination file paths.
    document.addEventListener('click', event => {
      if (event.defaultPrevented || !event.target || !event.target.closest) return;
      const link = event.target.closest('a[href]');
      if (!link || link.closest('[contenteditable], .ProseMirror')) return;
      let url;
      try { url = new URL(link.href, location.href); } catch { return; }
      if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
      const outbound = url.hostname !== 'getzipdrop.com' && !url.hostname.endsWith('.getzipdrop.com');
      if (outbound) window.gtag('event', 'click', {outbound: true, link_domain: url.hostname, link_url: url.origin});
      const extension = url.pathname.match(/\\.(pdf|xlsx?|docx?|txt|rtf|csv|exe|key|pp[ts]*x?|7z|pkg|rar|gz|zip|avi|mov|mp4|mpe?g|wmv|midi?|mp3|wav|wma)$/i);
      if (extension) window.gtag('event', 'file_download', {file_extension: extension[1].toLowerCase(), link_domain: url.hostname});
    });
    window.gtag('js', new Date());
    window.gtag('set', context());
    // Enhanced Measurement history pageviews must remain disabled in GA Admin.
    window.gtag('config', 'G-N4017QP0HN', {send_page_view: false});
    window.gtag('event', 'page_view', context());
  }`;
}

export function track(event: string, params: Params = {}) {
  if (typeof window === "undefined") return;
  if (window.location.hostname.toLowerCase() !== "www.getzipdrop.com") return;
  const g = (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag;
  if (typeof g !== "function") return;
  try {
    const internal = window.localStorage.getItem("zd_internal") === "1";
    g("event", event, { ...sanitizeAnalyticsParams(params), ...(internal ? { traffic_type: "internal" } : {}) });
  } catch {
    /* never break the app */
  }
}

export function sizeBucket(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return "<1MB";
  if (mb < 10) return "1-10MB";
  if (mb < 50) return "10-50MB";
  return "50MB+";
}

export function fileExt(name: string): string {
  const m = /\.([a-z0-9]{1,6})$/i.exec(name);
  return m ? m[1].toLowerCase() : "unknown";
}
