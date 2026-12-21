const { spawn } = require('node:child_process');
const { managedSpawn, jobs } = require('../utils/jobContext');
const path = require('node:path');

function runPdfProcess(command, args, { env, signal = jobs.getStore()?.signal, timeout, stdin }) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const windows = process.platform === 'win32';
    const child = managedSpawn(command, args, {
      env: { ...process.env, ...env }, detached: !windows, windowsHide: true,
      stdio: [stdin === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    });
    let stdout = '', stderr = '', failure, termination;
    const stop = (error) => {
      if (failure) return;
      failure = error;
      if (!child.pid) return;
      if (windows) {
        // Kill only this job's process tree, including CLI tools launched by Python.
        const taskkill = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe');
        termination = new Promise((done) => {
          const kill = spawn(taskkill, ['/PID', String(child.pid), '/T', '/F'], {
            windowsHide: true, stdio: 'ignore',
          });
          kill.once('error', () => { child.kill(); done(); });
          kill.once('close', (code) => {
            if (code !== 0 && child.exitCode === null) child.kill();
            done();
          });
        });
      } else {
        try { process.kill(-child.pid, 'SIGKILL'); }
        catch (err) { if (err.code !== 'ESRCH') child.kill('SIGKILL'); }
      }
    };
    const abort = () => stop(signal.reason);
    const timer = setTimeout(() => {
      const error = new Error('PDF compression process timed out');
      error.code = 'TIMEOUT';
      stop(error);
    }, timeout);
    signal?.addEventListener('abort', abort, { once: true });
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      if (failure) return;
      stdout += chunk;
      if (stdout.length > 4_000_000) stop(new Error('PDF compressor metadata exceeded its limit'));
    });
    child.stderr.setEncoding('utf8').on('data', (chunk) => {
      stderr = (stderr + chunk).slice(-8192);
    });
    if (stdin !== undefined) {
      child.stdin.on('error', () => stop(new Error('Could not send worker input')));
      child.stdin.end(stdin);
    }
    child.once('error', (error) => { failure ??= error; });
    child.once('close', async (code) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      await termination;
      failure ||= child.jobError;
      if (failure) reject(failure);
      else if (code !== 0) reject(new Error(`PDF compressor exited with code ${code}: ${stderr}`));
      else resolve({ stdout, stderr, code });
    });
  });
}

module.exports = { runPdfProcess };
