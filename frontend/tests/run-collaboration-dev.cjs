/* eslint-disable @typescript-eslint/no-require-imports */
// Start only owned local services, verify the normal UI, and optionally keep them running.
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const frontend = path.join(root, 'frontend');
const backend = path.join(root, 'backend');
const output = path.join(root, 'tmp-test', 'collaboration-local');
fs.mkdirSync(output, { recursive: true });
const log = fs.openSync(path.join(output, 'services.log'), 'a');
const children = [];
let stopping = false;
function start(args, cwd, env = {}, visible = false) {
  const child = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env },
    stdio: visible ? 'inherit' : ['ignore', log, log] });
  children.push(child);
  return child;
}
function stop() {
  if (stopping) return;
  stopping = true;
  for (const child of children.reverse()) if (child.exitCode === null && child.pid) {
    if (process.platform === 'win32') {
      try { execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
    } else child.kill('SIGTERM');
  }
  fs.closeSync(log);
}
process.on('SIGINT', () => { stop(); process.exit(); });
process.on('SIGTERM', () => { stop(); process.exit(); });
process.on('exit', stop);
async function free(port) {
  await new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', () => reject(new Error(`Port ${port} is already in use; no existing service was stopped.`)));
    server.listen(port, '127.0.0.1', () => server.close(resolve));
  });
}
async function ready(url, child) {
  for (let i = 0; i < 180; i++) {
    if (child.exitCode !== null) throw Error('Local service exited; inspect ' + output);
    try { if ((await fetch(url, { signal: AbortSignal.timeout(10000) })).ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw Error('Timed out waiting for ' + url);
}
async function main() {
  await free(3000); await free(5000);
  const api = start(['scripts/dev-local.cjs'], backend);
  await ready('http://localhost:5000/', api);
  const extra = process.argv.includes('--offline-fonts') ? {
    NEXT_FONT_GOOGLE_MOCKED_RESPONSES: path.join(frontend, '.collab-test-font.cjs'),
    NODE_OPTIONS: '--require ' + path.join(frontend, '.collab-test-font-pre.cjs'),
  } : {};
  const next = start(['node_modules/next/dist/bin/next', 'dev', '-H', 'localhost', '-p', '3000'], frontend, extra);
  await ready('http://localhost:3000/editor?type=word', next);
  console.log('Local services ready: http://localhost:3000 and http://localhost:5000');
  const test = start(['tests/collaboration-browser.cjs', '--focused-local'], frontend, {
    COLLAB_TEST_FRONTEND: 'http://localhost:3000', COLLAB_TEST_BACKEND: 'http://localhost:5000',
    COLLAB_TEST_OUTPUT: output,
  }, true);
  const result = await new Promise(resolve => test.once('exit', resolve));
  if (result !== 0) throw Error('Browser verification failed.');
  if (process.argv.includes('--keep')) {
    console.log('Verification passed. Local services remain running in this session.');
    await new Promise((_, reject) => {
      api.once('exit', () => reject(Error('Backend stopped.')));
      next.once('exit', () => reject(Error('Frontend stopped.')));
    });
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(stop);
