const express = require('express');
const crypto = require('node:crypto');
const Y = require('yjs');
const { WebSocketServer, WebSocket } = require('ws');
const { encrypt, decrypt } = require('../services/encryption');
const { allocateColor, distance, contrast } = require('./participant-colors');

const bounded = (key, fallback, min, max) => Math.min(max, Math.max(min, Number.parseInt(process.env[key] || '', 10) || fallback));
const MAX_STATE = bounded('COLLABORATION_MAX_DOCUMENT_BYTES', 2 * 1024 * 1024, 65536, 8 * 1024 * 1024);
const MAX_UPDATE = bounded('COLLABORATION_MAX_UPDATE_BYTES', MAX_STATE, 1024, MAX_STATE);
const REQUEST_MS = 10 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const hash = token => crypto.createHash('sha256').update(token).digest('hex');
const token = () => crypto.randomBytes(32).toString('base64url');
const code = () => String(crypto.randomInt(1000000)).padStart(6, '0');
const fail = (status, message) => Object.assign(new Error(message), { status });
// The relay is server-readable. Production requires a separate, explicit risk
// acknowledgement. An encrypted-mode request must never fall back to it.
function productionReady(env) {
  if (env.COLLABORATION_PRODUCTION_SERVER_READABLE_ACKNOWLEDGED !== 'true') return false;
  const key = env.ENCRYPTION_MASTER_KEY || '';
  if (!/^[A-Za-z0-9+/]{43}=$/.test(key) || Buffer.from(key, 'base64').length !== 32 ||
    Buffer.from(key, 'base64').toString('base64') !== key) return false;
  const origins = (env.COLLABORATION_ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  return origins.length > 0 && origins.every(origin => {
    try { const url = new URL(origin); return url.protocol === 'https:' && url.origin === origin; }
    catch { return false; }
  });
}
const enabled = () => process.env.COLLABORATION_ENABLED === 'true' &&
  process.env.COLLABORATION_ENCRYPTED_ENABLED !== 'true' &&
  (process.env.NODE_ENV !== 'production' || productionReady(process.env));
function originAllowed(origin) {
  if (!origin) return false;
  const allowed = (process.env.COLLABORATION_ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (allowed.includes(origin)) return true;
  return process.env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}
function limits() {
  const num = (key, fallback, max) => Math.min(max, Math.max(1, Number.parseInt(process.env[key] || '', 10) || fallback));
  const storageBytes = bounded('COLLABORATION_MAX_STORAGE_MB', 256, 1, 4096) * 1024 * 1024;
  const roomBudget = Math.ceil(MAX_STATE / 3) * 4 + 65536;
  return { ttl: num('COLLABORATION_TTL_HOURS', 24, 24) * 3600000,
    rooms: Math.min(num('COLLABORATION_MAX_ROOMS', 50, 1000), Math.floor(storageBytes / roomBudget)),
    members: num('COLLABORATION_MAX_MEMBERS', 8, 32),
    pending: num('COLLABORATION_MAX_PENDING', 12, 50) };
}
function decode(value, max) {
  if (typeof value !== 'string' || value.length > Math.ceil(max / 3) * 4 + 4 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) throw fail(400, 'Invalid document update.');
  const bytes = Buffer.from(value, 'base64');
  if (!bytes.length || bytes.length > max) throw fail(400, 'Document size limit exceeded.');
  return bytes;
}
// The editor accepts only a bounded rich-text tree. Do not accept arbitrary Yjs roots,
// executable URLs, HTML attributes or externally hosted images from another participant.
const nodes = new Set(['paragraph','heading','text','hardBreak','blockquote','bulletList','orderedList','listItem',
  'horizontalRule','codeBlock','table','tableRow','tableCell','tableHeader','taskList','taskItem','image',
  'sectionBreak','manualPageBreak','tableOfContents','documentField','documentNote','importBookmark','importField','importRule']);
const marks = new Set(['bold','italic','strike','code','link','underline','textStyle','highlight','subscript',
  'superscript','comment','trackChange','ooxmlRun']);
function safeValue(value, key = '', depth = 0) {
  if (depth > 32 || /^(on|srcdoc$|innerhtml$|__proto__$|constructor$|prototype$)/i.test(key))
    throw fail(400, 'Unsupported document attributes.');
  if (value == null || typeof value === 'boolean' || typeof value === 'number') return;
  if (typeof value === 'string') {
    if (value.length > MAX_STATE || /(?:javascript|vbscript)\s*:|(?:url|expression)\s*\(/i.test(value)) throw fail(400, 'Unsupported document attributes.');
    if (/^(src|href)$/i.test(key)) {
      const valid = key.toLowerCase() === 'src'
        ? /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(value)
        : /^(https?:\/\/|mailto:)/i.test(value);
      if (!valid) throw fail(400, 'External images and unsupported links cannot be shared.');
    }
    return;
  }
  if (typeof value !== 'object') throw fail(400, 'Unsupported document attributes.');
  for (const [k, v] of Object.entries(value)) safeValue(v, k, depth + 1);
}
function validateDoc(doc) {
  if ([...doc.share.keys()].some(k => k !== 'default' && k !== 'meta')) throw fail(400, 'Unsupported document content.');
  const root = doc.getXmlFragment('default');
  let count = 0;
  const visit = (item, depth) => {
    if (++count > 100000 || depth > 60) throw fail(400, 'Document is too complex.');
    if (item instanceof Y.XmlText) {
      for (const delta of item.toDelta()) {
        if (typeof delta.insert !== 'string') throw fail(400, 'Unsupported text content.');
        for (const [mark, attrs] of Object.entries(delta.attributes || {})) {
          if (!marks.has(mark.split('--')[0])) throw fail(400, 'Unsupported text formatting.');
          safeValue(attrs);
        }
      }
    } else if (item instanceof Y.XmlElement) {
      if (!nodes.has(item.nodeName)) throw fail(400, 'Unsupported document content.');
      safeValue(item.getAttributes());
      for (const child of item.toArray()) visit(child, depth + 1);
    } else throw fail(400, 'Unsupported document content.');
  };
  for (const child of root.toArray()) visit(child, 0);
  const meta = doc.getMap('meta').toJSON();
  if (Object.keys(meta).some(k => !['importMetadata','layoutData','filename'].includes(k))) throw fail(400, 'Unsupported document metadata.');
  if (meta.filename != null && (typeof meta.filename !== 'string' || !meta.filename.length ||
    meta.filename.length > 180 || /[\x00-\x1f/\\]/.test(meta.filename))) throw fail(400, 'Invalid filename.');
  safeValue(meta);
  const layout = meta.layoutData;
  if (layout) {
    const sizes = ['A3', 'A4', 'A5', 'Letter', 'Legal', 'Custom'];
    if (!sizes.includes(layout.pageSize) || !['portrait', 'landscape'].includes(layout.orientation) ||
      ![1, 2].includes(layout.columns) || typeof layout.showPageNumbers !== 'boolean' ||
      !layout.margins || ['top', 'right', 'bottom', 'left'].some(k =>
        !Number.isFinite(layout.margins[k]) || layout.margins[k] < 0 || layout.margins[k] > 5000) ||
      ['headerText', 'footerText', 'firstPageHeaderText', 'firstPageFooterText'].some(k =>
        typeof layout[k] !== 'string' || layout[k].length > 65536) ||
      ['customWidth', 'customHeight'].some(k => layout[k] != null &&
        (!Number.isFinite(layout[k]) || layout[k] < 48 || layout[k] > 5000)))
      throw fail(400, 'Unsupported document layout.');
  }
  for (const sections of [meta.importMetadata?.sections, meta.layoutData?.sections]) {
    if (!sections) continue;
    if (!Array.isArray(sections) || sections.length > 200) throw fail(400, 'Unsupported document layout.');
    for (const section of sections) {
      if (!section || !Number.isFinite(section.width) || !Number.isFinite(section.height) ||
        section.width < 48 || section.height < 48 || section.width > 5000 || section.height > 5000 ||
        !section.margins || ['top','right','bottom','left'].some(k =>
          !Number.isFinite(section.margins[k]) || Math.abs(section.margins[k]) > 5000))
        throw fail(400, 'Unsupported document layout.');
    }
  }
  const validateJsonNode = (node, depth = 0) => {
    if (!node || depth > 60 || (!nodes.has(node.type) && node.type !== 'doc'))
      throw fail(400, 'Unsupported document metadata.');
    if (node.marks && (!Array.isArray(node.marks) || node.marks.some(m => !marks.has(m.type))))
      throw fail(400, 'Unsupported document formatting.');
    if (node.content) {
      if (!Array.isArray(node.content)) throw fail(400, 'Unsupported document metadata.');
      node.content.forEach(n => validateJsonNode(n, depth + 1));
    }
  };
  for (const group of [meta.importMetadata?.headersFooters, meta.layoutData?.regions]) {
    if (!group) continue;
    for (const region of Object.values(group)) {
      if (!Array.isArray(region)) throw fail(400, 'Unsupported document metadata.');
      region.forEach(n => validateJsonNode(n));
    }
  }
  const state = Buffer.from(Y.encodeStateAsUpdate(doc));
  if (state.length > MAX_STATE) throw fail(413, 'Workspace document size limit exceeded.');
  return state.toString('base64');
}
function mergeState(previous, update) {
  const doc = new Y.Doc();
  try {
    if (previous) Y.applyUpdate(doc, Buffer.from(previous, 'base64'));
    Y.applyUpdate(doc, update);
    if (doc.store.pendingStructs || doc.store.pendingDs) throw fail(400, 'Incomplete document update.');
    return validateDoc(doc);
  } catch (e) { throw e.status ? e : fail(400, 'Invalid document update.'); }
  finally { doc.destroy(); }
}
function mongoStore(connection) {
  const sealed = Symbol('sealed snapshot');
  const aad = id => 'zipdrop-collaboration-v1:' + id;
  async function seal(room) {
    const { document, filename, ...record } = room;
    if (room.state !== 'active') return { ...record, members: [], cleanupPending: true };
    const cached = room[sealed];
    const payload = cached && cached.document === document && cached.filename === filename
      ? cached.payload
      : await encrypt(Buffer.from(JSON.stringify({ document, filename }), 'utf8'), aad(room._id));
    return { ...record, payload };
  }
  async function open(record) {
    if (!record || record.state !== 'active') return record;
    if (!record.payload) {
      // Migrate an existing local legacy record before returning it. A
      // revision check prevents overwriting a concurrent edit.
      if (typeof record.document !== 'string' || typeof record.filename !== 'string')
        throw fail(410, 'Workspace unavailable.');
      const occupied = [];
      for (const m of record.members || []) {
        if (m.status !== 'approved' && m.status !== 'pending') continue;
        if (!/^#[0-9a-f]{6}$/i.test(m.color || '') || contrast(m.color) < 4.5 ||
          occupied.some(c => distance(c, m.color) < 0.045)) m.color = allocateColor(occupied);
        if (!m.color) throw fail(409, 'No distinct participant colour is available.');
        occupied.push(m.color);
      }
      const encrypted = await seal(record);
      const result = await collection().replaceOne(
        { _id: record._id, revision: record.revision, state: 'active', payload: { $exists: false } },
        encrypted, { writeConcern: { w: 'majority' } });
      if (!result.matchedCount) return open(await collection().findOne({ _id: record._id }));
      record = encrypted;
    }
    const payload = Buffer.isBuffer(record.payload) ? record.payload : Buffer.from(record.payload.value());
    const { document, filename } = JSON.parse((await decrypt(payload, aad(record._id))).toString('utf8'));
    const { payload: _payload, ...room } = record;
    Object.defineProperty(room, sealed, { value: { document, filename, payload } });
    return Object.assign(room, { document, filename });
  }
  const collection = () => {
    if (connection.readyState !== 1 || !connection.db) throw fail(503, 'Collaboration storage is unavailable.');
    return connection.db.collection('collaboration_workspaces');
  };
  let indexes;
  const ready = async () => {
    const c = collection();
    if (!indexes) indexes = (async () => {
      // An expiry TTL on the payload record can bypass explicit cleanup.
      const existing = await c.indexes().catch(e => { if (e.code === 26) return []; throw e; });
      for (const index of existing) {
        if (index.key?.expiresAt === 1 && index.expireAfterSeconds != null) await c.dropIndex(index.name);
      }
      await c.createIndex({ code: 1 }, { unique: true, partialFilterExpression: { state: 'active' } });
      await c.createIndex({ purgeAt: 1 }, { expireAfterSeconds: 0 });
    })().catch(e => { indexes = null; throw e; });
    await indexes;
    return c;
  };
  const capacity = () => {
    collection();
    return connection.db.collection('collaboration_capacity');
  };
  const release = async id => {
    await capacity().updateOne({ _id: 'slots' }, { $pull: { slots: { id } } }, { writeConcern: { w: 'majority' } });
  };
  const finalize = async (c, id) => {
    await release(id);
    await c.updateOne({ _id: id, state: 'ended', cleanupPending: true },
      { $set: { purgeAt: new Date(Date.now() + 24 * 3600000) } });
    await c.deleteOne({ _id: id, state: 'ended', cleanupPending: true }, { writeConcern: { w: 'majority' } });
  };
  return {
    async get(id) { return open(await (await ready()).findOne({ _id: id, state: 'active',
      expiresAt: { $gt: new Date() }, createdAt: { $gt: new Date(Date.now() - 24 * 3600000) } })); },
    async byCode(code) { return open(await (await ready()).findOne({ code, state: 'active',
      expiresAt: { $gt: new Date() }, createdAt: { $gt: new Date(Date.now() - 24 * 3600000) } })); },
    async count() { return (await ready()).countDocuments({ state: 'active', expiresAt: { $gt: new Date() } }); },
    async insert(doc) {
      const c = await ready(), slots = capacity();
      try { await slots.updateOne({ _id: 'slots' }, { $setOnInsert: { slots: [] } }, { upsert: true }); }
      catch (e) { if (e.code !== 11000) throw e; }
      const live = { $filter: { input: { $ifNull: ['$slots', []] }, as: 's', cond: { $gt: ['$$s.expiresAt', new Date()] } } };
      const reserved = await slots.findOneAndUpdate(
        { _id: 'slots', $expr: { $lt: [{ $size: live }, limits().rooms] } },
        [{ $set: { slots: { $concatArrays: [live, [{ id: doc._id, expiresAt: doc.expiresAt }]] } } }],
        { returnDocument: 'after', writeConcern: { w: 'majority' } });
      if (!reserved) throw fail(503, 'Workspace capacity reached.');
      try { return await c.insertOne(await seal(doc), { writeConcern: { w: 'majority' } }); }
      catch (e) { await release(doc._id).catch(() => {}); throw e; }
    },
    async replace(doc, revision) {
      const c = await ready();
      const r = await c.replaceOne({ _id: doc._id, revision, state: 'active', expiresAt: { $gt: new Date() },
        createdAt: { $gt: new Date(Date.now() - 24 * 3600000) } }, await seal(doc), { writeConcern: { w: 'majority' } });
      if (r.modifiedCount === 1 && doc.state !== 'active') await finalize(c, doc._id).catch(() => {});
      return r.modifiedCount === 1;
    },
    async expire() {
      if (connection.readyState !== 1) return;
      collection();
      // Cleanup must also run when joining is disabled, without creating
      // collaboration collections on installations that never used it.
      if (!await connection.db.listCollections({ name: 'collaboration_workspaces' }, { nameOnly: true }).hasNext()) return;
      const c = await ready();
      await c.updateMany({ state: 'active', $expr: { $gt: ['$expiresAt', { $add: ['$createdAt', 24 * 3600000] }] } },
        [{ $set: { expiresAt: { $add: ['$createdAt', 24 * 3600000] } } }]);
      await c.updateMany({ state: 'active', expiresAt: { $lte: new Date() } },
        { $set: { state: 'ended', members: [], cleanupPending: true }, $unset: { code: '', document: '', filename: '', payload: '' } },
        { writeConcern: { w: 'majority' } });
      await c.updateMany({ state: 'ended', cleanupPending: { $ne: true } },
        { $set: { members: [], cleanupPending: true }, $unset: { code: '', document: '', filename: '', payload: '' } },
        { writeConcern: { w: 'majority' } });
      // Retry interrupted cleanup on subsequent maintenance runs.
      for await (const row of c.find({ state: 'ended', cleanupPending: true }, { projection: { _id: 1 } }).limit(100))
        await finalize(c, row._id);
      // Migrate bounded batches of legacy active snapshots to encrypted storage.
      for await (const row of c.find({ state: 'active', document: { $exists: true } }).limit(10)) await open(row);
    },
  };
}
function publicMember(m) { return { id: m.id, name: m.name, role: m.role, status: m.status, color: m.color, presenceId: m.presenceId }; }
function cursorPosition(value) {
  if (!value || typeof value !== 'object') throw fail(400, 'Invalid cursor.');
  const id = v => {
    if (!v || !Number.isSafeInteger(v.client) || v.client < 0 || v.client > 0xffffffff ||
      !Number.isSafeInteger(v.clock) || v.clock < 0) throw fail(400, 'Invalid cursor.');
    return { client: v.client, clock: v.clock };
  };
  const position = p => {
    if (!p || typeof p !== 'object' || (p.tname != null && p.tname !== 'default') ||
      !Number.isSafeInteger(p.assoc || 0) || Math.abs(p.assoc || 0) > 1) throw fail(400, 'Invalid cursor.');
    return { ...(p.tname ? { tname: p.tname } : {}), ...(p.type ? { type: id(p.type) } : {}),
      ...(p.item ? { item: id(p.item) } : {}), assoc: p.assoc || 0 };
  };
  return { anchor: position(value.anchor), head: position(value.head) };
}
function member(name, role, credential, occupied = []) {
  const color = allocateColor(occupied);
  if (!color) throw fail(409, 'No distinct participant colour is available.');
  return { id: crypto.randomUUID(), name, role, status: role === 'host' ? 'approved' : 'pending',
    tokenHash: hash(credential), presenceId: crypto.randomInt(1, 2147483647), color, requestedAt: new Date() };
}
function createCollaboration({ store, logger = () => {} }) {
  const router = express.Router();
  const wss = new WebSocketServer({ noServer: true, maxPayload: Math.ceil(MAX_UPDATE / 3) * 4 + 2048 });
  const sockets = new Map();
  const attempts = new Map();
  const rate = key => {
    const now = Date.now(), entry = attempts.get(key);
    if (!entry || entry.until <= now) {
      if (attempts.size > 10000) for (const [k, v] of attempts) if (v.until <= now) attempts.delete(k);
      if (attempts.size > 20000) throw fail(503, 'Please try again later.');
      attempts.set(key, { count: 1, until: now + 60000 }); return;
    }
    if (++entry.count > 20) throw fail(429, 'Too many collaboration attempts. Please try again later.');
  };
  const getRoom = async id => {
    if (!UUID.test(id || '')) throw fail(404, 'Workspace unavailable.');
    const room = await store.get(id);
    if (!room || room.state !== 'active' || +room.expiresAt <= Date.now()) throw fail(410, 'Workspace unavailable or ended.');
    return room;
  };
  const auth = (room, credential, pending = false) => {
    if (!TOKEN.test(credential || '')) throw fail(401, 'Authorization required.');
    const m = room.members.find(x => x.tokenHash === hash(credential));
    if (!m || !(m.status === 'approved' || (pending && m.status === 'pending')))
      throw fail(403, 'Workspace access is unavailable.');
    return m;
  };
  const mutate = async (id, fn) => {
    for (let i = 0; i < 8; i++) {
      const room = await getRoom(id), revision = room.revision;
      const result = await fn(room);
      room.revision++;
      try { if (await store.replace(room, revision)) return { room, result }; }
      catch (e) { if (e.code !== 11000) throw e; }
    }
    throw fail(409, 'Workspace changed. Please retry.');
  };
  const send = (ws, data) => { if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < MAX_STATE * 2) ws.send(JSON.stringify(data)); else ws.close(1013); };
  const announce = async room => {
    for (const peer of sockets.values()) {
      if (peer.roomId !== room._id) continue;
      const m = room.members.find(x => x.id === peer.memberId && x.status === 'approved');
      if (room.state !== 'active' || !m) {
        send(peer.ws, { type: room.state !== 'active' ? 'ended' : 'revoked' });
        peer.ws.close(1008); continue;
      }
      send(peer.ws, { type: 'members', members: room.members.filter(x => x.status === 'approved').map(x => ({
        ...publicMember(x), online: [...sockets.values()].some(p => p.roomId === room._id && p.memberId === x.id),
      })), pending: m.role === 'host' ? room.members.filter(x => x.status === 'pending' && Date.now() - +x.requestedAt < REQUEST_MS).map(publicMember) : [],
        code: room.code, allowJoin: room.allowJoin, expiresAt: room.expiresAt });
    }
  };
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!enabled()) return res.status(404).json({ error: 'Collaboration is unavailable.' });
    if (!originAllowed(req.headers.origin)) return res.status(403).json({ error: 'Origin is not allowed.' });
    try { if (req.path === '/create' || req.path === '/join') rate('http:' + req.ip); next(); }
    catch (e) { res.status(e.status || 500).json({ error: e.message }); }
  });
  router.use(express.json({ limit: Math.ceil(MAX_STATE / 3) * 4 + 65536 }));
  const endpoint = fn => async (req, res) => {
    try { res.json(await fn(req)); }
    catch (e) { if (!e.status) logger('collaboration request failed'); res.status(e.status || 503).json({ error: e.status ? e.message : 'Collaboration is temporarily unavailable.' }); }
  };
  const credential = req => /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1];
  router.post('/create', endpoint(async req => {
    const filename = String(req.body.filename || '').slice(0, 180);
    if (!filename || /[\x00-\x1f]/.test(filename)) throw fail(400, 'Invalid filename.');
    const { sourceId, fileIndex, privateSessionId } = req.body;
    if ((sourceId !== undefined && !UUID.test(sourceId) && !/^[a-f0-9]{64}$/i.test(sourceId)) ||
      (privateSessionId !== undefined && !UUID.test(privateSessionId)) ||
      (fileIndex !== undefined && (!Number.isSafeInteger(fileIndex) || fileIndex < 0 || fileIndex > 10000)))
      throw fail(400, 'Invalid source identity.');
    const document = mergeState('', decode(req.body.update, MAX_STATE));
    if (await store.count() >= limits().rooms) throw fail(503, 'Workspace capacity reached.');
    const secret = token(), host = member('Host', 'host', secret);
    const room = { _id: crypto.randomUUID(), sourceId: sourceId || crypto.randomUUID(), fileIndex, privateSessionId,
      state: 'active', filename, document, revision: 0, allowJoin: true,
      members: [host], nextGuest: 1, expiresAt: new Date(Date.now() + limits().ttl), createdAt: new Date() };
    for (let i = 0; i < 30; i++) {
      room.code = code();
      try { await store.insert(room); return { id: room._id, token: secret, code: room.code, memberId: host.id }; }
      catch (e) { if (e.code !== 11000) throw e; await store.expire(); }
    }
    throw fail(503, 'Unable to allocate a workspace code.');
  }));
  router.post('/join', endpoint(async req => {
    const { code: joinCode, requestToken } = req.body;
    if (!/^\d{6}$/.test(joinCode || '') || !TOKEN.test(requestToken || '')) throw fail(400, 'Enter a six-digit code.');
    const found = await store.byCode(joinCode);
    if (!found) throw fail(404, 'Invalid or expired collaboration code.');
    const { room } = await mutate(found._id, room => {
      if (room.code !== joinCode || !room.allowJoin) throw fail(403, 'This workspace is not accepting requests.');
      room.members = room.members.filter(m => m.status === 'approved' || Date.now() - +m.requestedAt < REQUEST_MS);
      // Keep recent decisions available to callers without allowing an unbounded member history.
      const declined = room.members.filter(m => m.status === 'declined');
      if (declined.length > limits().pending) {
        const discard = new Set(declined.slice(0, declined.length - limits().pending).map(m => m.id));
        room.members = room.members.filter(m => !discard.has(m.id));
      }
      if (room.members.some(m => m.tokenHash === hash(requestToken))) return;
      if (room.members.filter(m => m.status === 'pending').length >= limits().pending) throw fail(429, 'Too many pending requests.');
      let number = Number.isSafeInteger(room.nextGuest) ? room.nextGuest : 1;
      while (room.members.some(m => m.name === `Guest ${number}`)) number++;
      room.nextGuest = number + 1;
      const guest = member(`Guest ${number}`, 'editor', requestToken,
        room.members.filter(m => m.status === 'approved' || m.status === 'pending').map(m => m.color));
      while (room.members.some(m => m.presenceId === guest.presenceId)) guest.presenceId = crypto.randomInt(1, 2147483647);
      room.members.push(guest);
    });
    await announce(room);
    return { id: found._id, status: 'pending' };
  }));
  router.post('/:id/status', endpoint(async req => {
    const room = await getRoom(req.params.id);
    const supplied = credential(req);
    const declined = TOKEN.test(supplied || '') && room.members.find(m => m.tokenHash === hash(supplied) && m.status === 'declined');
    if (declined) return { status: 'declined' };
    const m = auth(room, supplied, true);
    if (m.status === 'pending' && Date.now() - +m.requestedAt >= REQUEST_MS) throw fail(410, 'Join request expired.');
    return { status: m.status, ...(m.status === 'approved' ? { filename: room.filename, memberId: m.id, role: m.role } : {}) };
  }));
  router.post('/:id/action', endpoint(async req => {
    const { action, memberId } = req.body;
    const { room } = await mutate(req.params.id, room => {
      const actor = auth(room, credential(req), action === 'cancel');
      if ((action === 'cancel' && actor.status === 'pending') || (action === 'leave' && actor.role !== 'host')) {
        room.members = room.members.filter(m => m.id !== actor.id); return;
      }
      if (actor.role !== 'host') throw fail(403, 'Host permission required.');
      const target = room.members.find(m => m.id === memberId && m.role !== 'host');
      if (action === 'allow' || action === 'disable') room.allowJoin = action === 'allow';
      else if (action === 'regenerate') { const previous = room.code; do { room.code = code(); } while (room.code === previous); }
      else if (action === 'end') { room.state = 'ended'; room.document = ''; delete room.code; }
      else if (action === 'approve' || action === 'decline' || action === 'remove') {
        if (!target) throw fail(404, 'Participant unavailable.');
        if (action === 'approve') {
          if (target.status !== 'pending' || Date.now() - +target.requestedAt >= REQUEST_MS) throw fail(410, 'Request expired.');
          if (room.members.filter(m => m.status === 'approved').length >= limits().members) throw fail(409, 'Workspace is full.');
          target.status = 'approved';
        } else if (action === 'decline') {
          if (target.status !== 'pending') throw fail(409, 'Request is no longer pending.');
          target.status = 'declined';
        } else room.members = room.members.filter(m => m.id !== target.id);
      } else throw fail(400, 'Unknown workspace action.');
    });
    await announce(room); return { ok: true };
  }));
  wss.on('connection', ws => {
    const connectionId = crypto.randomUUID();
    let peer, windowStart = Date.now(), messages = 0, lastPresence = 0;
    let byteWindow = Date.now(), receivedBytes = 0;
    const timeout = setTimeout(() => ws.close(1008), 5000);
    let queue = Promise.resolve(), queued = 0;
    ws.on('error', () => {});
    ws.on('message', raw => {
      if (++queued > 8) { ws.close(1013); return; }
      queue = queue.then(async () => {
        if (ws.readyState !== WebSocket.OPEN) return;
        if (Date.now() - byteWindow > 60000) { byteWindow = Date.now(); receivedBytes = 0; }
        receivedBytes += raw.length;
        if (receivedBytes > bounded('COLLABORATION_MAX_TRAFFIC_BYTES_PER_MINUTE', 32 * 1024 * 1024, 65536, 512 * 1024 * 1024))
          throw fail(429, 'Collaboration traffic limit reached.');
        if (Date.now() - windowStart > 1000) { windowStart = Date.now(); messages = 0; }
        if (++messages > 30) throw fail(429, 'Too many messages.');
        let msg;
        try { msg = JSON.parse(raw.toString()); } catch { throw fail(400, 'Invalid message.'); }
        if (!peer) {
          if (msg.type !== 'auth') throw fail(401, 'Authorization required.');
          const room = await getRoom(msg.id), m = auth(room, msg.token);
          if (ws.readyState !== WebSocket.OPEN) return;
          // One live connection per membership keeps its cursor identity unique.
          for (const existing of sockets.values()) if (existing.roomId === room._id && existing.memberId === m.id) {
            send(existing.ws, { type: 'replaced' }); existing.ws.close(1008);
          }
          peer = { ws, roomId: room._id, memberId: m.id, token: msg.token };
          sockets.set(connectionId, peer); clearTimeout(timeout);
          send(ws, { type: 'ready', document: room.document, revision: room.revision, member: publicMember(m), filename: room.filename, allowJoin: room.allowJoin });
          for (const other of sockets.values()) {
            const otherMember = room.members.find(x => x.id === other.memberId && x.status === 'approved');
            if (other !== peer && other.roomId === room._id && otherMember && other.cursor)
              send(ws, { type: 'presence', member: publicMember(otherMember), cursor: other.cursor });
          }
          await announce(room);
          return;
        }
        const room = await getRoom(peer.roomId), m = auth(room, peer.token);
        if (msg.type === 'update') {
          if (!UUID.test(msg.id || '')) throw fail(400, 'Invalid update identifier.');
          const update = decode(msg.update, MAX_UPDATE);
          const changed = await mutate(peer.roomId, current => {
            auth(current, peer.token);
            current.document = mergeState(current.document, update);
          });
          for (const p of sockets.values()) if (p.roomId === peer.roomId && p.ws !== ws &&
            changed.room.members.some(x => x.id === p.memberId && x.status === 'approved'))
            send(p.ws, { type: 'update', update: msg.update, revision: changed.room.revision });
          send(ws, { type: 'ack', id: msg.id, revision: changed.room.revision });
        } else if (msg.type === 'presence') {
          if (Date.now() - lastPresence < 70) return;
          lastPresence = Date.now();
          const cursor = msg.cursor == null ? null : cursorPosition(msg.cursor);
          peer.cursor = cursor;
          for (const p of sockets.values()) if (p.roomId === peer.roomId && p.ws !== ws &&
            room.members.some(x => x.id === p.memberId && x.status === 'approved'))
            send(p.ws, { type: 'presence', member: publicMember(m), cursor });
        } else throw fail(400, 'Unknown message.');
      }).catch(e => {
        if (!e.status || e.status >= 500) { ws.close(1013); return; }
        send(ws, { type: 'error', message: 'Workspace connection or update was rejected.' }); ws.close(1008);
      }).finally(() => { queued--; });
    });
    ws.on('close', () => {
      clearTimeout(timeout); sockets.delete(connectionId);
      if (peer) void getRoom(peer.roomId).then(announce).catch(() => {});
    });
  });
  function attach(server, address = req => req.socket.remoteAddress || 'unknown') {
    server.on('upgrade', (req, socket, head) => {
      const path = new URL(req.url || '/', 'http://localhost').pathname.replace(/^\/api(?=\/)/, '');
      if (path !== '/ws/collaboration') return;
      try {
        if (!enabled() || !originAllowed(req.headers.origin) || wss.clients.size >= 500) throw Error();
        rate('ws:' + address(req));
        wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req));
      } catch { socket.destroy(); }
    });
  }
  // Polling also revokes sockets on other instances and propagates membership changes.
  // Document updates are delivered in full when a revision was missed.
  let polling = false;
  const revisions = new Map();
  const timer = setInterval(async () => {
    if (polling) return;
    polling = true;
    try {
      const ids = new Set([...sockets.values()].map(p => p.roomId));
      for (const id of ids) {
        try {
          const room = await getRoom(id);
          if (revisions.get(id) !== room.revision) {
            revisions.set(id, room.revision);
            for (const p of sockets.values()) if (p.roomId === id) {
              try {
                auth(room, p.token);
                send(p.ws, { type: 'sync', document: room.document, revision: room.revision });
              } catch { send(p.ws, { type: 'revoked' }); p.ws.close(1008); }
            }
            await announce(room);
          }
        } catch (e) {
          for (const p of sockets.values()) if (p.roomId === id) {
            if (e.status === 410 || e.status === 404) { send(p.ws, { type: 'ended' }); p.ws.close(1008); }
            else p.ws.close(1013);
          }
        }
      }
      for (const id of revisions.keys()) if (!ids.has(id)) revisions.delete(id);
      await store.expire();
    } catch { logger('collaboration maintenance failed'); }
    finally { polling = false; }
  }, 2000);
  timer.unref();
  return { router, attach, close() { clearInterval(timer); for (const ws of wss.clients) ws.close(); wss.close(); } };
}
module.exports = { createCollaboration, mongoStore, mergeState, originAllowed, enabled };
