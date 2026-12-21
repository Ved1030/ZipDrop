const multer = require('multer');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { buildUploadPolicies } = require('./uploadPolicies');

const uploadError = (message, code, status = 413) => Object.assign(new Error(message), { code, status });

function createToolUploads(options = {}) {
  const quota = options.quota || require('./localStorage');
  const temp = options.tempManager || require('./secureTemp').secureTempManager;
  const profiles = options.profiles || buildUploadPolicies({ maxFileSize: quota.MAX_FILE_SIZE, mergeFileCount: options.mergeFileCount ?? require('../pdf-merger').MAX_FILE_COUNT });
  const maxConcurrent = options.maxConcurrent ?? quota.MAX_CONCURRENT_UPLOADS;
  const maxBufferedBytes = options.maxBufferedBytes ?? Math.max(1, ...Object.values(profiles).filter(p => p.mode === 'buffer').map(p => p.totalBytes));
  const timeoutMs = options.timeoutMs ?? quota.UPLOAD_TIMEOUT;
  if (!(maxConcurrent > 0 && maxBufferedBytes > 0 && timeoutMs > 0)) throw new Error('Invalid tool upload budget');
  let active = 0, buffered = 0;

  const receive = (field, count, array) => (req, res, next) => {
    if (!/^multipart\/form-data(?:;|$)/i.test(req.headers['content-type'] || '')) return next();
    const route = ((req.baseUrl || '') + req.path).replace(/\/+$/, '').toLowerCase();
    const profile = profiles[route];
    if (!profile) return next(uploadError('No upload policy for this route', 'UPLOAD_POLICY_MISSING', 500));
    const files = Math.min(profile.files, count);
    const wireLimit = profile.totalBytes + profile.fields * profile.fieldBytes + (files + profile.fields) * 16384 + 65536;
    const reject = error => {
      require('./backendSecurity').operationalLog('upload_rejected', 'tool-upload');
      if (!res.destroyed && !res.headersSent) {
        res.set('Connection', 'close');
        if (error.status === 503) res.set('Retry-After', '15');
        res.status(error.status || 500).json({ error: error.message, code: error.code });
      }
      req.resume();
    };
    const length = req.headers['content-length'];
    if (length !== undefined && (!/^\d+$/.test(String(length)) || !Number.isSafeInteger(Number(length)))) return reject(uploadError('Invalid Content-Length', 'INVALID_CONTENT_LENGTH', 400));
    if (Number(length) > wireLimit) return reject(uploadError('Upload request is too large', 'REQUEST_TOO_LARGE'));
    if (active >= maxConcurrent) return reject(uploadError('Too many active tool uploads. Try again shortly.', 'UPLOAD_BUSY', 503));
    active++;
    const state = { controller: new AbortController(), writes: new Set(), received: 0, fileBytes: 0, held: 0, running: false, failed: null, dir: null, reservation: null };
    const onProcessingAbort = () => fail(req.processingSignal.reason || uploadError('Processing cancelled', 'JOB_ABORTED', 408));
    req.uploadSignal = state.controller.signal;
    let timer, heartbeat, cleanupPromise;
    const cleanup = () => cleanupPromise ||= (async () => {
      clearTimeout(timer); clearInterval(heartbeat);
      await Promise.allSettled([state.startup, state.reading, ...state.writes]);
      let removed = true;
      try {
        if (state.dir) {
          const root = path.resolve(temp.baseDir) + path.sep;
          if (!path.resolve(state.dir).startsWith(root)) throw new Error('Temporary path is outside upload storage');
          await fs.promises.rm(state.dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
        }
      } catch (error) { removed = false; console.error('[Tool upload cleanup]', error.code || 'CLEANUP_FAILED'); }
      if (removed && state.reservation) {
        try { await quota.settleUploadReservation(state.reservation); }
        catch (error) { console.error('[Tool upload reservation]', error.code || 'RELEASE_FAILED'); }
      }
      for (const file of req.files || (req.file ? [req.file] : [])) delete file.buffer;
      buffered -= state.held; active--;
      req.off('data', onData); req.off('aborted', onAbort); req.off('error', onError);
      res.off('close', onClose); res.off('finish', onFinish);
      req.processingSignal?.removeEventListener('abort', onProcessingAbort);
    })();
    req.cleanupToolUpload = cleanup;
    const fail = (error, respond = true) => {
      if (state.failed) return;
      state.failed = error; state.controller.abort(error);
      clearTimeout(timer);
      req.off('data', onData); req.unpipe();
      if (respond) reject(error);
      if (!state.running) void cleanup();
    };
    const onData = chunk => {
      state.received += chunk.length;
      if (state.received > wireLimit) fail(uploadError('Upload request is too large', 'REQUEST_TOO_LARGE'));
    };
    const onAbort = () => fail(uploadError('Upload interrupted', 'UPLOAD_ABORTED', 408), false);
    const onError = () => onAbort();
    const onClose = () => { if (!res.writableFinished) onAbort(); };
    const onFinish = () => { if (!state.running) void cleanup(); };
    req.on('aborted', onAbort); req.on('error', onError); res.on('close', onClose); res.on('finish', onFinish);
    req.processingSignal?.addEventListener('abort', onProcessingAbort, { once: true });
    timer = setTimeout(() => fail(uploadError('Upload timed out', 'UPLOAD_TIMEOUT', 408)), timeoutMs); timer.unref?.();
    const storage = {
      _handleFile(_req, file, cb) {
        const filename = crypto.randomBytes(24).toString('hex');
        const destination = path.join(state.dir, filename);
        let size = 0;
        file.stream.once('limit', () => fail(uploadError('File exceeds this tool’s upload limit', 'FILE_TOO_LARGE')));
        const counter = new Transform({ transform(chunk, _encoding, done) {
          size += chunk.length; state.fileBytes += chunk.length;
          if (size > profile.fileBytes || state.fileBytes > profile.totalBytes) {
            const error = uploadError('Files exceed this tool’s upload size limit', 'FILE_TOO_LARGE'); fail(error); return done(error);
          }
          done(null, chunk);
        }});
        const writing = pipeline(file.stream, counter, fs.createWriteStream(destination, { flags: 'wx', mode: 0o600 }), { signal: state.controller.signal });
        state.writes.add(writing);
        writing.then(() => cb(null, { destination: state.dir, filename, path: destination, size }), error => cb(error))
          .finally(() => state.writes.delete(writing));
      },
      _removeFile(_req, file, cb) { fs.unlink(file.path, error => cb(error?.code === 'ENOENT' ? null : error)); },
    };
    state.startup = (async () => {
      state.reservation = await quota.reserveQuota(profile.totalBytes, { purpose: 'tool-upload' });
      state.controller.signal.throwIfAborted();
      state.dir = temp.generateTempWorkDir();
      // Keep existing age-based temp cleanup from deleting an active upload/work item.
      heartbeat = setInterval(() => { const now = new Date(); fs.promises.utimes(state.dir, now, now).catch(() => {}); }, Math.max(1000, Math.min(60000, (quota.TEMP_FILE_MAX_AGE || 3600000) / 4)));
      heartbeat.unref?.();
    })();
    state.startup.then(() => {
      if (state.failed) return;
      const parser = multer({ storage, limits: { fileSize: profile.fileBytes + 1, files, fields: profile.fields, fieldSize: profile.fieldBytes, fieldNameSize: 100, parts: files + profile.fields, headerPairs: 64 } });
      req.on('data', onData);
      (array ? parser.array(field, files) : parser.single(field))(req, res, async error => {
        if (state.failed) return;
        clearTimeout(timer); req.off('data', onData);
        if (error) {
          const status = /^LIMIT_/.test(error.code || '') && error.code !== 'LIMIT_UNEXPECTED_FILE' ? 413 : 400;
          return fail(uploadError(error.message, error.code || 'MULTIPART_ERROR', status));
        }
        try {
          if (profile.mode === 'buffer') {
            if (buffered + state.fileBytes > maxBufferedBytes) return fail(uploadError('Upload memory budget is busy. Try again shortly.', 'UPLOAD_MEMORY_BUSY', 503));
            state.held = state.fileBytes; buffered += state.held;
            state.reading = (async () => {
              for (const file of req.files || (req.file ? [req.file] : [])) {
                state.controller.signal.throwIfAborted();
                file.buffer = await fs.promises.readFile(file.path, { signal: state.controller.signal });
              }
            })();
            await state.reading;
          }
          if (!state.failed) next();
        } catch (error) { fail(uploadError('Upload could not be read', error.code || 'UPLOAD_READ_FAILED', 500)); }
      });
    }).catch(error => {
      const storageError = /QUOTA|DISK_SPACE/.test(error.code || '');
      fail(uploadError(storageError ? 'Insufficient temporary storage' : 'Upload could not be prepared', error.code || 'UPLOAD_FAILED', storageError ? 507 : 500));
    });
    req.beginToolUploadHandler = () => { state.running = true; };
  };
  return {
    single: field => receive(field, 1, false),
    array: (field, count) => receive(field, count, true),
    wrap: handler => async (req, res, next) => {
      req.beginToolUploadHandler?.();
      req.beginProcessingJob?.();
      let failed = false;
      try { return await handler(req, res, next); }
      catch (error) { failed = true; throw error; }
      finally {
        // A pass-through result may still reference its input Buffer while a
        // slow client downloads it. Do not recycle the lease before delivery.
        if (!failed && req.cleanupToolUpload && !res.writableFinished && !res.destroyed) {
          await new Promise(resolve => {
            const done = () => { res.off('finish', done); res.off('close', done); resolve(); };
            res.once('finish', done); res.once('close', done);
          });
        }
        await require('../utils/jobContext').drainChildren();
        await req.cleanupToolUpload?.();
        req.completeProcessingJob?.();
      }
    },
    getState: () => ({ active, buffered, maxConcurrent, maxBufferedBytes }),
    profiles,
  };
}
module.exports = { createToolUploads };
