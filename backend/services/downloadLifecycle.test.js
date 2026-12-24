const {test} = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter, once} = require('node:events');
const {Readable} = require('node:stream');
const {setTimeout: delay} = require('node:timers/promises');
const {DownloadAdmission} = require('./downloadAdmission');
const {createDownloadHandler, downloadError} = require('./downloadLifecycle');
function fixture(operation, options = {}) {
  const admission = new DownloadAdmission({maxActive:1, maxWaiting:2, waitMs:100, perClient:1});
  const metadataAdmission = new DownloadAdmission({maxActive:1, maxWaiting:0, waitMs:100, perClient:1});
  const req = Object.assign(new EventEmitter(), {method:'GET',params:{code:'AB12'},socket:{remoteAddress:'fixture'}});
  const res = Object.assign(new EventEmitter(), {headersSent:false,destroyed:false,writableFinished:false,
    removeHeader(){}, set(){return this;}, status(n){this.code=n;return this;}, json(body){this.body=body;return this;}, destroy(){this.destroyed=true;}});
  const handler = createDownloadHandler({admission,metadataAdmission,validCode:c=>c==='AB12',prepareMs:1000,idleMs:1000,...options},operation);
  return {admission,metadataAdmission,req,res,run:()=>handler(req,res)};
}
test('invalid, missing and expired errors release capacity; HEAD uses separate bounded admission', async () => {
  const f=fixture(async()=>{throw downloadError(410,'EXPIRED','File has expired');});
  f.req.params.code='!'; await f.run(); assert.equal(f.res.code,400);
  f.req.params.code='AB12';
  for(let i=0;i<5;i++){await f.run();assert.equal(f.res.code,410);}
  assert.equal(f.admission.active,0);
  f.req.method='HEAD';await f.run();assert.equal(f.metadataAdmission.active,0);
});
test('source failure is recorded as failure even when it closes the response', async () => {
  const f=fixture(async(_req,res,ctx)=>{
    const source=ctx.watch(new Readable({read(){}}));
    source.emit('error',new Error('storage failure'));
    res.destroyed=true; res.emit('close');
    throw new Error('pipeline failed');
  });
  await f.run();
  assert.equal(f.admission.snapshot().failed,1);
  assert.equal(f.admission.snapshot().cancelled,0);
  assert.equal(f.admission.active,0);
});
test('disconnect during preparation holds the slot until cleanup completes', async () => {
  let start, cleaned=false;
  const started=new Promise(r=>start=r);
  const f=fixture(async(_req,_res,{signal})=>{
    start();try{await delay(10000,undefined,{signal});}finally{await delay(30);cleaned=true;}
  });
  const work=f.run();await started;f.res.destroyed=true;f.res.emit('close');
  assert.equal(f.admission.active,1);assert.equal(cleaned,false);
  await work;assert.equal(cleaned,true);assert.equal(f.admission.active,0);
  assert.equal(f.admission.snapshot().cancelled,1);assert.equal(f.req.listenerCount('aborted'),0);
});
test('preparation and transfer inactivity timeouts cancel work and release after cleanup', async () => {
  for(const transfer of [false,true]){
    const f=fixture(async(_req,_res,ctx)=>{
      if(transfer)ctx.beginTransfer();
      await delay(10000,undefined,{signal:ctx.signal});
    },{prepareMs:20,idleMs:20});
    await Promise.all([f.run(),delay(40)]);
    assert.equal(f.res.code,504);assert.equal(f.admission.active,0);assert.equal(f.admission.snapshot().timedOut,1);
  }
});
