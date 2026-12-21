const { AsyncLocalStorage } = require('node:async_hooks');
const { spawn } = require('node:child_process');
const path = require('node:path');
const jobs = new AsyncLocalStorage();

function stopTree(child) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  if (process.platform !== 'win32') {
    try { process.kill(-child.pid, 'SIGKILL'); } catch (error) { if (error.code !== 'ESRCH') child.kill('SIGKILL'); }
    return Promise.resolve();
  }
  return new Promise(resolve => {
    const killer = spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32/taskkill.exe'), ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    killer.once('error', () => { child.kill(); resolve(); });
    killer.once('close', () => { if (child.exitCode === null) child.kill(); resolve(); });
  });
}

function managedSpawn(command, args, options = {}) {
  const context = jobs.getStore();
  const signal = options.signal || context?.signal;
  signal?.throwIfAborted();
  const { timeout, signal: _signal, ...rest } = options;
  const child = spawn(command, args, { ...rest, detached: process.platform !== 'win32', windowsHide: true });
  let termination, timer;
  const stop = () => { termination ||= stopTree(child); };
  let outputBytes = 0;
  for (const stream of [child.stdout, child.stderr]) stream?.on('data', chunk => {
    outputBytes += chunk.length;
    if (outputBytes > 8 * 1024 * 1024) {
      child.jobError ||= Object.assign(new Error('Worker output exceeded its limit'), { code: 'WORKER_OUTPUT_LIMIT', status: 503 }); stop();
    }
  });
  signal?.addEventListener('abort', stop, { once: true });
  if (timeout > 0) timer = setTimeout(() => {
    child.jobError ||= Object.assign(new Error('Worker processing timed out'), { code: 'PROCESSING_TIMEOUT', status: 504 }); stop();
  }, timeout);
  const closed = new Promise(resolve => child.once('close', async () => {
    if (signal?.aborted) child.jobError ||= signal.reason;
    clearTimeout(timer); signal?.removeEventListener('abort', stop); await termination; resolve();
  }));
  if (context) { context.children.add(closed); closed.then(() => context.children.delete(closed)); }
  if (signal?.aborted) stop();
  return child;
}

async function drainChildren(context = jobs.getStore()) {
  while (context?.children.size) await Promise.allSettled([...context.children]);
}
module.exports = { jobs, managedSpawn, stopTree, drainChildren };
