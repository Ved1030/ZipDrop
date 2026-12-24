const {test} = require('node:test');
const assert = require('node:assert/strict');
const {DownloadAdmission} = require('./downloadAdmission');
const make = options => new DownloadAdmission({maxActive:2, perClient:2, maxWaiting:4, waitMs:100, ...options});

test('leases release once and admission stays bounded', async () => {
  const gate = make();
  const a = await gate.acquire('a'), b = await gate.acquire('b');
  const pending = gate.acquire('c');
  assert.equal(gate.snapshot().active, 2); assert.equal(gate.snapshot().queued, 1);
  assert.equal(a.release('successful', 10), true); assert.equal(a.release(), false);
  const c = await pending; assert.equal(gate.snapshot().active, 2);
  b.release('cancelled'); c.release('failed');
  assert.equal(gate.snapshot().active, 0); assert.equal(gate.snapshot().bytes, 10);
});
test('queued cancellation, timeout, and saturation do not leak capacity', async () => {
  const gate = make({maxActive:1, perClient:1, maxWaiting:1, waitMs:30});
  const first = await gate.acquire('a'); const controller = new AbortController();
  const pending = gate.acquire('b', controller.signal);
  await assert.rejects(gate.acquire('c'), {code:'DOWNLOAD_CONCURRENCY_LIMIT'});
  controller.abort(new Error('gone')); await assert.rejects(pending, /gone/);
  // Keep the event loop alive while the queue's unref'ed timer expires.
  const timeout = gate.acquire('d');
  await Promise.all([assert.rejects(timeout, {code:'DOWNLOAD_CONCURRENCY_LIMIT'}), new Promise(r => setTimeout(r, 50))]);
  first.release(); assert.equal(gate.snapshot().active, 0); assert.equal(gate.snapshot().queued, 0);
});
test('client isolation and queue rotation allow other clients to proceed', async () => {
  const gate = make({maxActive:2, perClient:1});
  const a = await gate.acquire('a'), b = await gate.acquire('b');
  const a2 = gate.acquire('a'), c = gate.acquire('c');
  b.release(); const c1 = await c;
  assert.equal(gate.snapshot().queued, 1);
  a.release(); const a3 = await a2; c1.release(); a3.release();
  assert.equal(gate.snapshot().active, 0);
});
