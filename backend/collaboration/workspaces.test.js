const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const Y = require('yjs');
const { WebSocket } = require('ws');
const { startFixture } = require('./test-fixture');

const origin = 'http://localhost:3510';
const credential = () => crypto.randomBytes(32).toString('base64url');
const b64 = data => Buffer.from(data).toString('base64');
test('participant palette stays distinct and readable through the room limit', () => {
  const { allocateColor, distance, contrast } = require('./participant-colors');
  const assigned = [];
  for (let i=0; i<32; i++) {
    const color = allocateColor(assigned);
    assert(color);
    assert(contrast(color) >= 4.5);
    assert(assigned.every(other => distance(color, other) >= 0.045));
    assigned.push(color);
  }
  assert.equal(new Set(assigned).size, 32);
});
function sample(text) {
  const doc = new Y.Doc(), p = new Y.XmlElement('paragraph'), t = new Y.XmlText();
  doc.getXmlFragment('default').insert(0, [p]); p.insert(0, [t]); t.insert(0, text);
  return doc;
}
function connect(port, id, token, requestOrigin = origin) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/api/ws/collaboration`, { origin: requestOrigin });
  const messages = [], listeners = [];
  ws.on('error', () => {});
  ws.on('open', () => ws.send(JSON.stringify({ type: 'auth', id, token })));
  ws.on('message', raw => {
    const msg = JSON.parse(raw); messages.push(msg);
    for (const listener of [...listeners]) listener();
  });
  function wait(type, predicate = () => true) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { remove(); reject(Error('Timed out: ' + type)); }, 10000);
      const check = () => {
        const index = messages.findIndex(m => m.type === type && predicate(m));
        if (index >= 0) { const [m] = messages.splice(index, 1); clearTimeout(timeout); remove(); resolve(m); }
      };
      const remove = () => { const i = listeners.indexOf(check); if (i >= 0) listeners.splice(i, 1); };
      listeners.push(check); check();
    });
  }
  return { ws, wait, send: msg => ws.send(JSON.stringify(msg)) };
}
test('Mongo-backed authorization, CRDT convergence, isolation and lifecycle', { timeout: 90000 }, async () => {
  const cpu = process.cpuUsage(), memory = process.memoryUsage().rss;
  const fixture = await startFixture(), peers = [], docs = [];
  let restarted;
  const post = async (path, body, token, requestOrigin = origin) => {
    const response = await fetch(`http://127.0.0.1:${fixture.port}/api/collaboration${path}`, {
      method: 'POST', headers: { origin: requestOrigin, 'content-type': 'application/json',
        ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
  try {
    const original = sample('Assignment'); docs.push(original);
    const update = b64(Y.encodeStateAsUpdate(original));
    const malicious = new Y.Doc(); docs.push(malicious);
    malicious.getXmlFragment('default').insert(0, [new Y.XmlElement('script')]);
    assert.equal((await post('/create', { name:'A', filename:'bad.docx', update:b64(Y.encodeStateAsUpdate(malicious)) })).status, 400);
    assert.equal((await post('/create', { name:'A', filename:'Assignment.docx', update }, null, 'https://evil.example')).status, 403);
    const created = await post('/create', { name:'A', filename:'Assignment.docx', update });
    assert.equal(created.status, 200);
    const db = require('mongoose').connection.db;
    const initialStats = await db.command({ collStats:'collaboration_workspaces' });
    const { id, code, token } = created.body;
    // Storage is encrypted with a server-managed key, not end-to-end.
    const stored = await db.collection('collaboration_workspaces').findOne({ _id:id });
    assert.equal(stored.document, undefined);
    assert.equal(stored.filename, undefined);
    assert(stored.payload);
    const { decrypt } = require('../services/encryption');
    const encrypted = Buffer.isBuffer(stored.payload) ? stored.payload : Buffer.from(stored.payload.value());
    const plaintext = JSON.parse((await decrypt(encrypted, 'zipdrop-collaboration-v1:' + id)).toString());
    const serverDoc = new Y.Doc(); docs.push(serverDoc);
    Y.applyUpdate(serverDoc, Buffer.from(plaintext.document, 'base64'));
    assert(serverDoc.getXmlFragment('default').toString().includes('Assignment'));
    assert.equal(stored.allowJoin, true);
    assert(+stored.expiresAt - +stored.createdAt <= 24 * 3600000);
    const legacyId = crypto.randomUUID();
    const legacy = { ...stored, _id:legacyId, code:'legacy-migration-test', document:plaintext.document, filename:'Legacy.docx' };
    delete legacy.payload;
    await db.collection('collaboration_workspaces').insertOne(legacy);
    const migrationStore = require('./workspaces').mongoStore(require('mongoose').connection);
    assert.equal((await migrationStore.get(legacyId)).filename, 'Legacy.docx');
    const migrated = await db.collection('collaboration_workspaces').findOne({ _id:legacyId });
    assert(migrated.payload);
    assert.equal(migrated.document, undefined);
    await db.collection('collaboration_workspaces').updateOne({ _id:legacyId }, { $set:{ expiresAt:new Date(0) } });
    await migrationStore.expire();
    assert.match(code, /^\d{6}$/);
    const guest = credential();
    assert.equal((await post('/join', { code, name:'B', requestToken:guest })).status, 200);
    const waiting = await post('/' + id + '/status', {}, guest);
    assert.deepEqual(waiting.body, { status:'pending' });
    assert.equal((await post('/' + id + '/action', { action:'approve' }, guest)).status, 403);
    const denied = connect(fixture.port, id, guest); peers.push(denied);
    await denied.wait('error');
    const host = connect(fixture.port, id, token); peers.push(host);
    const initial = await host.wait('ready');
    const rejected = credential();
    await post('/join', { code, name:'Rejected', requestToken:rejected });
    const request = await host.wait('members', m => m.pending.some(p => p.name === 'Guest 2'));
    const rejectedId = request.pending.find(p => p.name === 'Guest 2').id;
    assert.equal((await post('/' + id + '/action', { action:'decline', memberId:rejectedId }, token)).status, 200);
    assert.deepEqual((await post('/' + id + '/status', {}, rejected)).body, { status:'declined' });
    const pending = await host.wait('members', m => m.pending.length === 1);
    assert.equal((await post('/' + id + '/action', { action:'approve', memberId:pending.pending[0].id }, token)).status, 200);
    const other = connect(fixture.port, id, guest); peers.push(other);
    const ready = await other.wait('ready');
    assert.equal(initial.member.name, 'Host');
    assert.equal(ready.member.name, 'Guest 1');
    assert.notEqual(initial.member.color, ready.member.color);
    assert.equal((await post('/' + id + '/action', { action:'disable' }, token)).status, 200);
    assert.equal((await post('/join', { code, requestToken:credential() })).status, 403);
    assert.equal((await post('/' + id + '/status', {}, guest)).body.status, 'approved');
    assert.equal((await post('/' + id + '/action', { action:'allow' }, token)).status, 200);
    const a = new Y.Doc(), b = new Y.Doc(); docs.push(a,b);
    Y.applyUpdate(a, Buffer.from(initial.document, 'base64'));
    Y.applyUpdate(b, Buffer.from(ready.document, 'base64'));
    const privateDoc = sample('Assignment'); docs.push(privateDoc);
    const edit = (doc, text) => {
      const t = doc.getXmlFragment('default').get(0).get(0);
      t.insert(t.length, text);
      return b64(Y.encodeStateAsUpdate(doc));
    };
    const ua = edit(a, ' A'), ub = edit(b, ' B');
    const aid = crypto.randomUUID(), bid = crypto.randomUUID();
    host.send({ type:'update', id:aid, update:ua }); other.send({ type:'update', id:bid, update:ub });
    await Promise.all([host.wait('ack', m=>m.id===aid), other.wait('ack', m=>m.id===bid)]);
    const afterEdits = await db.collection('collaboration_workspaces').findOne({ _id:id });
    assert.equal(+afterEdits.expiresAt, +stored.expiresAt, 'Editing must not extend the absolute expiry');
    host.send({ type:'update', id:aid, update:ua });
    await host.wait('ack', m=>m.id===aid);
    Y.applyUpdate(a, Buffer.from((await host.wait('update', m=>m.update===ub)).update, 'base64'));
    Y.applyUpdate(b, Buffer.from((await other.wait('update', m=>m.update===ua)).update, 'base64'));
    const content = doc => doc.getXmlFragment('default').toString();
    assert.equal(content(a), content(b)); assert.equal(content(privateDoc), content(original));
    assert.notEqual(content(a), content(privateDoc));
    const room2 = await post('/create', { name:'C', filename:'Assignment.docx', update });
    assert.equal((await post('/' + room2.body.id + '/status', {}, token)).status, 403);
    assert.equal((await post('/' + id + '/action', { action:'regenerate' }, token)).status, 200);
    assert.equal((await post('/join', { code, name:'D', requestToken:credential() })).status, 404);
    const reconnect = connect(fixture.port, id, guest); peers.push(reconnect);
    const recovered = await reconnect.wait('ready');
    assert.equal(recovered.member.color, ready.member.color);
    const restored = new Y.Doc(); docs.push(restored); Y.applyUpdate(restored, Buffer.from(recovered.document, 'base64'));
    assert.equal(content(restored), content(a));
    // Recreate the collaboration service against the same real MongoDB database.
    const http = require('node:http'), express = require('express'), mongoose = require('mongoose');
    const { createCollaboration, mongoStore } = require('./workspaces');
    const service = createCollaboration({ store: mongoStore(mongoose.connection) });
    const app = express(); app.use('/api/collaboration', service.router);
    const server = http.createServer(app); service.attach(server);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    restarted = { service, server };
    const afterRestart = connect(server.address().port, id, token); peers.push(afterRestart);
    const persisted = await afterRestart.wait('ready');
    const restartDoc = new Y.Doc(); docs.push(restartDoc);
    Y.applyUpdate(restartDoc, Buffer.from(persisted.document, 'base64'));
    assert.equal(content(restartDoc), content(a));
    assert.equal((await post('/' + id + '/action', { action:'remove', memberId:ready.member.id }, token)).status, 200);
    assert.equal((await post('/' + id + '/status', {}, guest)).status, 403);
    assert.equal((await post('/' + id + '/action', { action:'end' }, token)).status, 200);
    assert.equal((await post('/' + id + '/status', {}, token)).status, 410);
    const previousLimit = process.env.COLLABORATION_MAX_ROOMS;
    process.env.COLLABORATION_MAX_ROOMS = '2';
    try {
      const creates = await Promise.all(Array.from({ length:3 }, (_, i) =>
        post('/create', { name:'Capacity ' + i, filename:'Test.docx', update })));
      assert.equal(creates.filter(r => r.status === 200).length, 1);
      assert.equal(creates.filter(r => r.status === 503).length, 2);
    } finally {
      if (previousLimit === undefined) delete process.env.COLLABORATION_MAX_ROOMS;
      else process.env.COLLABORATION_MAX_ROOMS = previousLimit;
    }
    const cancelled = credential();
    assert.equal((await post('/join', { code:room2.body.code, name:'Cancel', requestToken:cancelled })).status, 200);
    assert.equal((await post('/' + room2.body.id + '/action', { action:'cancel' }, cancelled)).status, 200);
    assert.equal((await post('/' + room2.body.id + '/status', {}, cancelled)).status, 403);
    await db.collection('collaboration_workspaces').updateOne({ _id:room2.body.id }, { $set:{ expiresAt:new Date(0) } });
    assert.equal((await post('/' + room2.body.id + '/status', {}, room2.body.token)).status, 410);
    // A failed reservation release leaves a payload-free tombstone for retry.
    let failRelease = true;
    const retryStore = require('./workspaces').mongoStore({ readyState:1, db: {
      listCollections: (...args) => db.listCollections(...args),
      collection(name) {
      const collection = db.collection(name);
      if (name !== 'collaboration_capacity') return collection;
      return new Proxy(collection, { get(target, key) {
        if (key === 'updateOne') return async (...args) => {
          if (failRelease && args[1]?.$pull) { failRelease = false; throw Error('Simulated release failure'); }
          return target.updateOne(...args);
        };
        const value = target[key]; return typeof value === 'function' ? value.bind(target) : value;
      } });
    } } });
    await assert.rejects(retryStore.expire(), /Simulated release failure/);
    const tombstone = await db.collection('collaboration_workspaces').findOne({ _id:room2.body.id });
    assert.equal(tombstone.payload, undefined);
    assert.equal(tombstone.document, undefined);
    assert.equal(tombstone.cleanupPending, true);
    await retryStore.expire();
    assert.equal(await db.collection('collaboration_workspaces').findOne({ _id:room2.body.id }), null);
    const slots = await db.collection('collaboration_capacity').findOne({ _id:'slots' });
    assert(!slots.slots.some(slot => slot.id === room2.body.id));
    await new Promise(resolve => setTimeout(resolve, 2300));
    const expired = await db.collection('collaboration_workspaces').findOne({ _id:room2.body.id });
    assert(!expired || (expired.state === 'ended' && !expired.document && !expired.payload));
    const encryptedFlag = process.env.COLLABORATION_ENCRYPTED_ENABLED;
    try {
      process.env.COLLABORATION_ENCRYPTED_ENABLED = 'true';
      assert.equal((await post('/create', { filename:'Blocked.docx', update })).status, 404,
        'An encrypted request must never fall back to the readable relay');
    } finally {
      if (encryptedFlag === undefined) delete process.env.COLLABORATION_ENCRYPTED_ENABLED;
      else process.env.COLLABORATION_ENCRYPTED_ENABLED = encryptedFlag;
    }
    const productionNames = ['NODE_ENV', 'COLLABORATION_ALLOWED_ORIGINS', 'COLLABORATION_PRODUCTION_SERVER_READABLE_ACKNOWLEDGED'];
    const previousProduction = Object.fromEntries(productionNames.map(name => [name, process.env[name]]));
    try {
      process.env.NODE_ENV = 'production';
      process.env.COLLABORATION_ALLOWED_ORIGINS = 'https://www.getzipdrop.com';
      delete process.env.COLLABORATION_PRODUCTION_SERVER_READABLE_ACKNOWLEDGED;
      assert.equal((await post('/create', { filename:'Prod.docx', update }, null, 'https://www.getzipdrop.com')).status, 404);
      process.env.COLLABORATION_PRODUCTION_SERVER_READABLE_ACKNOWLEDGED = 'true';
      assert.equal((await post('/create', { filename:'Prod.docx', update }, null, 'https://evil.example')).status, 403);
      assert.equal((await post('/create', { filename:'Prod.docx', update }, null, 'https://www.getzipdrop.com')).status, 200);
    } finally {
      for (const name of productionNames) {
        if (previousProduction[name] === undefined) delete process.env[name];
        else process.env[name] = previousProduction[name];
      }
    }
    const usage = process.cpuUsage(cpu);
    const finalStats = await db.command({ collStats:'collaboration_workspaces' });
    console.log('Integration process CPU ms', Math.round((usage.user + usage.system) / 1000),
      'RSS delta bytes', process.memoryUsage().rss - memory, 'initial Yjs bytes', Buffer.from(update, 'base64').length);
    console.log('Mongo logical collection growth bytes', finalStats.size - initialStats.size,
      'peak test WebSocket peers', peers.length);
  } finally {
    for (const peer of peers) peer.ws.terminate();
    for (const doc of docs) doc.destroy();
    if (restarted) { restarted.service.close(); await new Promise(resolve => restarted.server.close(resolve)); }
    await fixture.close();
  }
});
