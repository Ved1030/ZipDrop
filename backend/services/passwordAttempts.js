const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { integer, ipKey, operationalLog } = require('./backendSecurity');

function createPasswordAttemptGuard({ file, now = Date.now, max = integer('RATE_UNLOCK_MAX', 8), globalMax = integer('RATE_UNLOCK_GLOBAL_MAX', 100), windowMs = integer('RATE_WINDOW_MS', 60000) }) {
  let state = { reset: 0, total: 0, entries: {} }, chain = Promise.resolve(), unavailable = false;
  const ready = (async () => {
    try {
      const info = await fs.stat(file); if (info.size > 2 * 1024 * 1024) throw new Error('ATTEMPT_JOURNAL_SIZE');
      const parsed = JSON.parse(await fs.readFile(file, 'utf8'));
      if (!Number.isFinite(parsed.reset) || !Number.isSafeInteger(parsed.total) || parsed.total < 0 || !parsed.entries || Object.keys(parsed.entries).length > 10000 || Object.entries(parsed.entries).some(([key, n]) => !/^[a-f0-9]{64}$/.test(key) || !Number.isSafeInteger(n) || n < 0)) throw new Error('ATTEMPT_JOURNAL_INVALID');
      state = parsed;
    } catch (error) { if (error.code !== 'ENOENT') unavailable = true; }
  })();
  return async (req, res, next) => {
    if (req.unlockRateChecked) return next();
    await ready;
    if (unavailable) { operationalLog('attempt_journal_unavailable', 'unlock'); return res.status(503).json({ error: 'Password processing is temporarily unavailable', code: 'ATTEMPT_STORAGE_UNAVAILABLE' }); }
    const time = now();
    if (time >= state.reset) state = { reset: time + windowMs, total: 0, entries: {} };
    const key = crypto.createHash('sha256').update(ipKey(req.ip || req.socket.remoteAddress)).digest('hex');
    const count = state.entries[key] || 0;
    if (count >= max || state.total >= globalMax || (!count && Object.keys(state.entries).length >= 10000)) {
      operationalLog('rate_rejected', 'unlock');
      const retryAfter = Math.max(1, Math.ceil((state.reset - time) / 1000));
      res.set('Retry-After', String(retryAfter)); return res.status(429).json({ error: 'Too many unlock attempts. Try again shortly.', code: 'RATE_LIMITED', retryAfter });
    }
    state.entries[key] = count + 1; state.total++;
    // Persist admission before accepting password work, including invalid attempts.
    const snapshot = JSON.stringify(state);
    chain = chain.then(async () => {
      await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
      const temporary = file + '.tmp'; await fs.writeFile(temporary, snapshot, { mode: 0o600 }); await fs.rename(temporary, file);
    });
    try { await chain; req.unlockRateChecked = true; next(); }
    catch { unavailable = true; operationalLog('attempt_journal_write_failed', 'unlock'); res.status(503).json({ error: 'Password processing is temporarily unavailable', code: 'ATTEMPT_STORAGE_UNAVAILABLE' }); }
  };
}
let shared;
function passwordAttemptGuard(req, res, next) {
  shared ||= createPasswordAttemptGuard({ file: path.join(require('./localStorage').STORAGE_ROOT, '.password-attempts.json') });
  return shared(req, res, next);
}
module.exports = { createPasswordAttemptGuard, passwordAttemptGuard };
