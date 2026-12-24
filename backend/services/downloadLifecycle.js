const { Transform } = require('node:stream');

function downloadError(status, code, message, extra = {}) {
  return Object.assign(new Error(message), {status, code, publicDownloadError:true, ...extra});
}
function timeoutError() { return downloadError(504, 'DOWNLOAD_TIMEOUT', 'Download timed out. Please try again.'); }
function disconnected() { return downloadError(499, 'DOWNLOAD_CANCELLED', 'Download cancelled.'); }

// The lease covers lookup, preparation, streaming and cleanup. It is released only
// after the operation settles, including when the response has already closed.
function createDownloadHandler({admission, metadataAdmission, validCode, prepareMs, idleMs, overallMs = 0, mapError = e => e}, operation) {
  return async (req, res) => {
    const controller = new AbortController(), {signal} = controller;
    let lease, timer, overall, streamError, bytes = 0, reason = 'failed';
    const cancel = () => { if (!signal.aborted) controller.abort(disconnected()); };
    const close = () => { if (!res.writableFinished) cancel(); };
    const arm = ms => { clearTimeout(timer); timer = setTimeout(() => controller.abort(timeoutError()), ms); timer.unref?.(); };
    req.once('aborted', cancel); res.once('close', close);
    if (req.aborted || res.destroyed) cancel();
    const context = {
      signal,
      beginPreparation() { arm(prepareMs); },
      beginTransfer() { arm(idleMs); },
      watch(stream) { stream.on('error', error => { if (!signal.aborted) streamError = error; }); return stream; },
      meter() { return new Transform({transform(chunk, _encoding, callback) { bytes += chunk.length; arm(idleMs); callback(null, chunk); }}); },
    };
    try {
      if (!validCode(req.params.code)) throw downloadError(400, 'INVALID_CODE_FORMAT', 'Invalid code format');
      const gate = req.method === 'HEAD' ? metadataAdmission : admission;
      lease = await gate.acquire(req.ip || req.socket.remoteAddress || 'unknown', signal);
      signal.throwIfAborted(); arm(prepareMs);
      if (overallMs) { overall = setTimeout(() => controller.abort(timeoutError()), overallMs); overall.unref?.(); }
      await operation(req, res, context);
      reason = signal.aborted ? (signal.reason?.code === 'DOWNLOAD_TIMEOUT' ? 'timedOut' : 'cancelled') : 'successful';
    } catch (error) {
      const failure = signal.reason?.code === 'DOWNLOAD_TIMEOUT' ? signal.reason : streamError ? mapError(streamError) : signal.aborted ? signal.reason : mapError(error);
      reason = failure?.code === 'DOWNLOAD_TIMEOUT' ? 'timedOut' : signal.aborted && !streamError ? 'cancelled' : 'failed';
      if (!res.destroyed && !res.headersSent) {
        const publicError = failure?.publicDownloadError ? failure : null;
        for (const header of ['Content-Length','Content-Disposition','Content-Type','Content-Range','Accept-Ranges','X-E2EE-File','X-Original-Filename','X-Mime-Type','X-Chunk-Count']) res.removeHeader(header);
        if (publicError?.retryAfter) res.set('Retry-After', String(publicError.retryAfter));
        if (publicError?.rangeSize !== undefined) res.set('Content-Range', `bytes */${publicError.rangeSize}`);
        res.status(publicError?.status && publicError.status !== 499 ? publicError.status : 500).json({
          error: publicError ? publicError.message : 'Download failed',
          ...(publicError?.code ? {code:publicError.code} : {}),
          ...(publicError?.retryAfter ? {retryAfter:publicError.retryAfter} : {}),
        });
      } else if (!res.destroyed && !res.writableFinished) res.destroy();
    } finally {
      clearTimeout(timer); clearTimeout(overall);
      req.off('aborted', cancel); res.off('close', close);
      lease?.release(reason, bytes);
    }
  };
}
module.exports = {createDownloadHandler, downloadError};
