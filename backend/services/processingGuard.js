const { ConcurrencyLimiter } = require('../utils/concurrencyLimiter');
const { integer, operationalLog } = require('./backendSecurity');

function createProcessingGuard(options = {}) {
  const limiter = new ConcurrencyLimiter({ name: 'http-processing', maxConcurrent: integer('MAX_CONCURRENT_PROCESSING_JOBS', 2), ...options });
  const middleware = (req, res, next) => {
    const route = req.path.replace(/\/+$/, '').toLowerCase();
    const heavy = req.method === 'POST' && (/^\/(convert(?:\/|-)|compress\/|image-tools\/|pdf\/|editor\/import\/)/.test(route));
    const diagnostic = (req.method === 'GET' || req.method === 'HEAD') && (/diagnostic/.test(route) || route === '/health/compression');
    if (!heavy && !diagnostic) return next();
    const controller = new AbortController();
    let runningHandler = false, complete;
    const done = new Promise(resolve => complete = resolve);
    const cancel = () => controller.abort(Object.assign(new Error('Request disconnected'), { code: 'JOB_ABORTED', status: 408 }));
    const close = () => { if (!res.writableFinished) cancel(); if (!runningHandler) complete(); };
    req.once('aborted', cancel); res.once('close', close);
    const finish = () => { if (!runningHandler) complete(); }; res.once('finish', finish);
    req.beginProcessingJob = () => { runningHandler = true; };
    req.completeProcessingJob = () => complete();
    void limiter.run(async signal => {
      req.processingSignal = signal;
      const abort = () => {
        if (!res.headersSent && !res.destroyed) res.status(signal.reason?.status || 504).json({ error: 'Processing cancelled or timed out', code: signal.reason?.code || 'PROCESSING_TIMEOUT' });
        if (!runningHandler) complete();
      };
      signal.addEventListener('abort', abort, { once: true });
      try { if (!signal.aborted) next(); await done; }
      finally { signal.removeEventListener('abort', abort); }
    }, controller.signal).catch(error => {
      operationalLog(error.code === 'QUEUE_FULL' ? 'queue_full' : 'job_rejected', 'http-processing');
      if (!res.headersSent && !res.destroyed) {
        res.set('Retry-After', String(error.retryAfter || 15));
        res.status(error.status || 503).json({ error: error.message, code: error.code || 'PROCESSING_UNAVAILABLE', retryAfter: error.retryAfter || 15 });
      }
    }).finally(() => { req.off('aborted', cancel); res.off('close', close); res.off('finish', finish); });
  };
  middleware.wrap = handler => async (req, res, next) => {
    req.beginProcessingJob?.();
    try { return await handler(req, res, next); }
    finally { await require('../utils/jobContext').drainChildren(); req.completeProcessingJob?.(); }
  };
  middleware.limiter = limiter; return middleware;
}
module.exports = { createProcessingGuard };
