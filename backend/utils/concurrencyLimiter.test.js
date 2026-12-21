const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getEventListeners } = require('node:events');
const { ConcurrencyLimiter } = require('./concurrencyLimiter');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

test('bounded FIFO concurrency and load never exceed worker count', async () => {
  const limiter = new ConcurrencyLimiter({ maxConcurrent: 3, maxQueue: 20, timeout: 1000 });
  let active = 0, peak = 0; const starts = [];
  await Promise.all(Array.from({ length:20 }, (_, i) => limiter.run(async () => {
    starts.push(i); active++; peak = Math.max(active, peak); await sleep(5); active--;
  })));
  assert.equal(peak,3); assert.deepEqual(starts,Array.from({length:20},(_,i)=>i)); assert.equal(limiter.running,0);
});

test('timeout retains slot AND caller lease until the actual operation finishes', async () => {
  const limiter = new ConcurrencyLimiter({maxConcurrent:1, timeout:20}); let release, settled=false;
  const task = limiter.run(()=>new Promise(resolve=>release=resolve)).catch(e=>{settled=true;return e;});
  await sleep(40); assert.equal(limiter.running,1); assert.equal(settled,false);
  release(); assert.equal((await task).code,'PROCESSING_TIMEOUT'); assert.equal(limiter.running,0);
});

test('a queued task starts only after timed-out predecessor actually settles', async () => {
  const limiter = new ConcurrencyLimiter({maxConcurrent:1,timeout:20}); let release, started=false;
  const first=limiter.run(()=>new Promise(resolve=>release=resolve)).catch(e=>e);
  const next=limiter.run(()=>{started=true;}); await sleep(40); assert.equal(started,false); release();
  await first; await next; assert.equal(started,true); assert.equal(limiter.running,0);
});

test('queued abort never executes work or leaves waiting listeners', async () => {
  const limiter=new ConcurrencyLimiter({maxConcurrent:1,timeout:1000});let release;
  const active=limiter.run(()=>new Promise(resolve=>release=resolve)); const controller=new AbortController();
  const pending=limiter.run(()=>assert.fail('aborted work ran'),controller.signal).catch(e=>e);controller.abort();
  assert.ok(await pending instanceof Error);assert.equal(limiter.queue.length,0);assert.equal(getEventListeners(controller.signal,'abort').length,0); release();await active;
});

test('running abort reaches derived worker signal; slot waits for real completion', async () => {
  const limiter=new ConcurrencyLimiter({maxConcurrent:1,timeout:1000}), controller=new AbortController();let signal,release;
  const pending=limiter.run(s=>{signal=s;return new Promise(resolve=>release=resolve);},controller.signal).catch(e=>e);
  controller.abort();assert.equal(signal.aborted,true);assert.equal(limiter.running,1);release();assert.ok(await pending instanceof Error);assert.equal(limiter.running,0);
});

test('release is exactly once for success, failure and cancellation; never negative', async () => {
  const limiter=new ConcurrencyLimiter({maxConcurrent:1,timeout:1000});let releases=0;const release=limiter._releaseSlot.bind(limiter);
  limiter._releaseSlot=task=>{releases++;release(task);};
  await limiter.run(()=>7);await assert.rejects(limiter.run(()=>{throw new Error('Task failed');}),/Task failed/);
  const controller=new AbortController();const work=limiter.run(async()=>{await sleep(10);},controller.signal).catch(e=>e);controller.abort();await work;
  assert.equal(releases,3);assert.equal(limiter.running,0);
});

test('clear rejects waiting jobs without cancelling already running work', async () => {
  const limiter=new ConcurrencyLimiter({maxConcurrent:1,timeout:1000});let release;
  const running=limiter.run(()=>new Promise(resolve=>release=resolve));const waiting=limiter.run(()=>assert.fail('cleared task ran')).catch(e=>e);
  limiter.clear();assert.equal((await waiting).code,'QUEUE_CLEARED');assert.equal(limiter.running,1);assert.equal(limiter.queue.length,0);release();await running;
});

test('status includes configured bounds and abort listeners are removed on completion', async () => {
  const limiter=new ConcurrencyLimiter({maxConcurrent:2,maxQueue:3,queueTimeout:40,timeout:1000,name:'test'}), controller=new AbortController();
  assert.deepEqual(limiter.getStatus(),{name:'test',maxConcurrent:2,running:0,queued:0,maxQueue:3,queueTimeout:40,timeout:1000});
  await limiter.run(()=>{},controller.signal);assert.equal(getEventListeners(controller.signal,'abort').length,0);controller.abort();assert.equal(limiter.running,0);
});

test('abort after timeout preserves the original timeout reason and frees no extra slot', async () => {
  const limiter=new ConcurrencyLimiter({maxConcurrent:1,timeout:20}), controller=new AbortController();let release;
  const result=limiter.run(()=>new Promise(resolve=>release=resolve),controller.signal).catch(e=>e);
  await sleep(40);controller.abort();release();assert.equal((await result).code,'PROCESSING_TIMEOUT');assert.equal(limiter.running,0);
});

test('zero waiting capacity rejects overload without retaining queued jobs', async () => {
  const limiter=new ConcurrencyLimiter({maxConcurrent:1,maxQueue:0,timeout:1000});let release;
  const running=limiter.run(()=>new Promise(resolve=>release=resolve));await assert.rejects(limiter.run(()=>{}),{code:'QUEUE_FULL'});assert.equal(limiter.queue.length,0);release();await running;
});
