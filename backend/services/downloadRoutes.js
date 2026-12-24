const fs = require('node:fs');
const { pipeline, finished } = require('node:stream/promises');
const { once } = require('node:events');
const { createDownloadHandler, downloadError } = require('./downloadLifecycle');
const { sanitizeDownloadFilename } = require('../utils/downloadFilename');

function parseRange(header, size) {
  if (!header) return null;
  const invalid = () => downloadError(416, 'INVALID_RANGE', 'Requested range is not available.', {rangeSize:size});
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2]) || !Number.isSafeInteger(size) || size <= 0) throw invalid();
  let start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  let end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (![start,end].every(Number.isSafeInteger) || start < 0 || start > end || start >= size || (!match[1] && Number(match[2]) === 0)) throw invalid();
  return {start,end};
}

function createDownloadRoutes(d) {
  const {store, isE2EERecord, decryptFileMetadata, getFileInfo, readStream, prepareVerifiedDownload,
    reserveStorageQuota, releaseStorageReservation, archiveFactory, admission} = d;
  const fail = (status, code, message) => { throw downloadError(status, code, message); };
  async function share(req, ctx) {
    const file = await store.findOne({file_id:req.params.code}, {signal:ctx.signal});
    ctx.signal.throwIfAborted();
    if (!file) fail(404, undefined, 'Invalid code');
    if (file.expiry_time && new Date(file.expiry_time) < new Date()) fail(410, 'EXPIRED', 'File has expired');
    return file;
  }
  async function entry(file, index, ctx) {
    if (!/^\d+$/.test(index) || !Number.isSafeInteger(Number(index)) || Number(index) >= (file.files?.length || 0)) fail(400, 'INVALID_INDEX', 'Invalid file index');
    const item = file.files[Number(index)];
    let key, name;
    if (isE2EERecord(file) || file.is_encrypted) {
      if (!item.enc_file_url || !item.enc_file_name) fail(400, 'INVALID_METADATA', 'Invalid file metadata');
      const metadata = await decryptFileMetadata(file, item);
      key = metadata.storageKey; name = metadata.fileName;
    } else { key = String(item.file_url || '').split('/').pop(); name = item.file_name; }
    ctx.signal.throwIfAborted();
    let info;
    try { info = await getFileInfo(key); } catch { /* Invalid or missing storage key. */ }
    ctx.signal.throwIfAborted();
    if (!info?.exists) fail(404, 'NOT_FOUND', 'File not found in storage');
    return {key, name:String(name || 'download'), mime:item.mime_type || 'application/octet-stream', item, size:info.size};
  }
  async function verified(file, item, ctx) {
    // Reserve before writing plaintext, and hold the lease until deletion completes.
    const reservation = await reserveStorageQuota(item.item.file_size, {purpose:'verified-download'});
    let prepared;
    try {
      ctx.signal.throwIfAborted();
      prepared = await prepareVerifiedDownload(item.key, file, {signal:ctx.signal});
      ctx.signal.throwIfAborted();
    } catch (error) {
      if (prepared) await cleanup(prepared.tempPath);
      releaseStorageReservation(reservation); throw error;
    }
    return {size:prepared.size, stream:() => fs.createReadStream(prepared.tempPath), close:async () => {
      await cleanup(prepared.tempPath); releaseStorageReservation(reservation);
    }};
  }
  async function cleanup(tempPath) {
    try { await fs.promises.rm(tempPath, {force:true}); } catch { admission.cleanupFailed(); }
  }
  const wrap = operation => createDownloadHandler(d.lifecycle, operation);
  const individual = e2ee => wrap(async (req, res, ctx) => {
    const file = await share(req, ctx);
    if (e2ee && !isE2EERecord(file)) fail(400, 'NOT_E2EE', 'Not an E2EE file');
    if (!e2ee && isE2EERecord(file)) fail(400, 'E2EE_DOWNLOAD_REQUIRED', 'Use /download-e2ee for client-encrypted files');
    const item = await entry(file, req.params.index, ctx);
    let prepared, stream;
    try {
      const canRange = e2ee || !file.is_encrypted;
      const size = canRange ? item.size : item.item.file_size;
      const filename = sanitizeDownloadFilename(item.name);
      res.set({'Content-Type':e2ee ? 'application/octet-stream' : item.mime,
        'Content-Disposition':`attachment; filename="${filename}${e2ee ? '.e2ee' : ''}"`,
        'Accept-Ranges':canRange ? 'bytes' : 'none'});
      if (e2ee) res.set({'X-E2EE-File':'true','X-Original-Filename':filename,'X-Mime-Type':item.mime,'X-Chunk-Count':item.item.chunk_count || 1});
      const range = canRange && req.method !== 'HEAD' && !req.headers['if-range'] ? parseRange(req.headers.range, size) : null;
      if (range) { res.status(206); res.set('Content-Range', `bytes ${range.start}-${range.end}/${size}`); }
      res.set('Content-Length', range ? range.end - range.start + 1 : size);
      if (req.method === 'HEAD') { res.end(); return; }
      if (!canRange) {
        prepared = await verified(file, item, ctx);
        res.set('Content-Length', prepared.size); stream = prepared.stream();
      } else ({stream} = await readStream(item.key, range || {}));
      ctx.signal.throwIfAborted(); ctx.beginTransfer();
      await pipeline(ctx.watch(stream), ctx.meter(), res, {signal:ctx.signal});
    } finally {
      if (stream) { stream.destroy(); await finished(stream, {cleanup:true}).catch(() => {}); }
      await prepared?.close();
    }
  });
  const zip = wrap(async (req, res, ctx) => {
    const file = await share(req, ctx);
    if (file.file_name === 'text') fail(400, 'NOT_ZIPPABLE', 'Text shares cannot be downloaded as zip');
    if (isE2EERecord(file)) fail(400, 'E2EE_DOWNLOAD_REQUIRED', 'E2EE shares must be decrypted client-side');
    const folder = typeof req.query.folder === 'string' ? req.query.folder.replace(/\\/g, '/').replace(/\/+$/, '') : '';
    if (folder.split('/').some(part => part === '.' || part === '..')) fail(400, 'INVALID_FOLDER', 'Invalid folder');
    const entries = [];
    for (const [index, raw] of (file.files || []).entries()) {
      ctx.signal.throwIfAborted();
      const name = folder && file.is_encrypted ? (await decryptFileMetadata(file, raw)).fileName : raw.file_name;
      if (!folder || String(name || '').replace(/\\/g, '/').startsWith(folder + '/')) entries.push(index);
    }
    if (folder && !entries.length) fail(404, 'FOLDER_NOT_FOUND', 'Folder not found');
    res.set({'Content-Type':'application/zip','Content-Disposition':`attachment; filename="zipdrop-${req.params.code}.zip"`});
    if (req.method === 'HEAD') { res.end(); return; }
    const archive = ctx.watch(archiveFactory());
    const transfer = pipeline(archive, ctx.meter(), res, {signal:ctx.signal});
    // Observe failures immediately while a file is being prepared.
    transfer.catch(() => {});
    const abort = () => archive.abort();
    ctx.signal.addEventListener('abort', abort, {once:true});
    try {
      for (const index of entries) {
        ctx.signal.throwIfAborted(); ctx.beginPreparation();
        const item = await entry(file, String(index), ctx);
        let prepared, stream;
        try {
          if (file.is_encrypted) { prepared = await verified(file, item, ctx); stream = prepared.stream(); }
          else ({stream} = await readStream(item.key));
          ctx.signal.throwIfAborted(); ctx.beginTransfer();
          const ready = Promise.all([once(archive, 'entry', {signal:ctx.signal}), finished(stream, {cleanup:true})]);
          archive.append(ctx.watch(stream), {name:item.name.replace(/\\/g,'/').split('/').filter(p => p && p !== '.' && p !== '..').map(sanitizeDownloadFilename).join('/') || 'download'});
          await ready;
        } finally {
          if (stream) { stream.destroy(); await finished(stream, {cleanup:true}).catch(() => {}); }
          await prepared?.close();
        }
      }
      await archive.finalize(); await transfer;
      d.recordZip?.(req.params.code);
    } catch (error) { archive.abort(); archive.destroy(error); await transfer.catch(() => {}); throw error; }
    finally { ctx.signal.removeEventListener('abort', abort); }
  });
  return {individual:individual(false), e2ee:individual(true), zip};
}
module.exports = {createDownloadRoutes, parseRange};
