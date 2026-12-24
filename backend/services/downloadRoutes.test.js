const {test} = require('node:test');
const assert = require('node:assert/strict');
const {Readable} = require('node:stream');
const {setTimeout: delay} = require('node:timers/promises');
const express = require('express');
const archiver = require('archiver');
const {DownloadAdmission} = require('./downloadAdmission');
const {createDownloadRoutes} = require('./downloadRoutes');
const {createDownloadHandler} = require('./downloadLifecycle');

test('HTTP overload, shared-client queue expiry and disconnect recover capacity', async () => {
  const admission=new DownloadAdmission({maxActive:2,perClient:1,maxWaiting:2,waitMs:250});
  const metadataAdmission=new DownloadAdmission({maxActive:1,maxWaiting:0,waitMs:100});
  const app=express();
  // Synthetic identities simulate two clients and multiple users behind one IP.
  app.use((req,_res,next)=>{Object.defineProperty(req,'ip',{value:req.headers['x-test-client']});next();});
  app.get('/download/:code',createDownloadHandler({admission,metadataAdmission,validCode:()=>true,
    prepareMs:5000,idleMs:5000},async(_req,_res,{signal})=>{
      await delay(10000,undefined,{signal});
    }));
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  const url='http://127.0.0.1:'+server.address().port+'/download/AB12';
  const controllers=[];
  const request=client=>{
    const controller=new AbortController();controllers.push(controller);
    return {controller,promise:fetch(url,{headers:{'x-test-client':client},signal:controller.signal}).catch(()=>null)};
  };
  const wait=async predicate=>{for(let i=0;i<100&&!predicate();i++)await delay(5);assert.ok(predicate());};
  try {
    request('shared');await wait(()=>admission.active===1);
    const queued=request('shared');await wait(()=>admission.waiting.length===1);
    request('other');await wait(()=>admission.active===2);
    const expires=request('third');await wait(()=>admission.waiting.length===2);
    const rejected=await request('fourth').promise;
    assert.equal(rejected.status,503);assert.ok(rejected.headers.get('retry-after'));
    queued.controller.abort();await wait(()=>admission.waiting.length===1);
    const timed=await expires.promise;assert.equal(timed.status,503);
    controllers.forEach(c=>c.abort());
    await wait(()=>admission.active===0&&admission.waiting.length===0);
    assert.equal(admission.snapshot().available,2);
  } finally {
    controllers.forEach(c=>c.abort());
    await new Promise(r=>server.close(r));
  }
});

test('HTTP routes handle ranges, expiry, cancellation and preparation cleanup', async () => {
  const admission=new DownloadAdmission({maxActive:2,perClient:2,maxWaiting:3,waitMs:100});
  const metadataAdmission=new DownloadAdmission({maxActive:2,perClient:2,maxWaiting:0,waitMs:100});
  const data=Buffer.from('fixture content'), records={
    GOOD:{files:[{file_url:'plain',file_name:'folder/example.txt',file_size:data.length}]},
    OLD1:{expiry_time:new Date(0),files:[]},
    SLOW:{files:[{file_url:'slow',file_name:'slow.txt',file_size:100000}]},
    PREP:{is_encrypted:true,files:[{enc_file_name:'x',enc_file_url:'x',file_size:data.length}]},
  };
  let streamsClosed=0, reservations=0, preparing=0;
  const routes=createDownloadRoutes({admission,lifecycle:{admission,metadataAdmission,validCode:c=>/^[A-Z0-9]{4}$/.test(c),prepareMs:1000,idleMs:1000},
    store:{findOne:async({file_id})=>records[file_id]},isE2EERecord:()=>false,
    decryptFileMetadata:async()=>({storageKey:'plain',fileName:'example.txt'}),
    getFileInfo:async key=>({exists:true,size:key==='slow'?100000:data.length}),
    reserveStorageQuota:async()=>{reservations++;return 'lease';},releaseStorageReservation:()=>{reservations--;},
    prepareVerifiedDownload:async(_key,_file,{signal})=>{preparing++;try{await delay(10000,undefined,{signal});}finally{preparing--;};},
    readStream:async(key,range)=>{
      if(key!=='slow')return {stream:Readable.from([data.subarray(range.start||0,range.end===undefined?data.length:range.end+1)])};
      let timer;const stream=new Readable({read(){if(!timer)timer=setInterval(()=>this.push(Buffer.alloc(1024)),10);},destroy(error,cb){clearInterval(timer);streamsClosed++;cb(error);}});
      return {stream};
    },archiveFactory:()=>archiver('zip',{zlib:{level:1}})});
  const app=express();app.get('/download/:code/:index',routes.individual);app.get('/download-e2ee/:code/:index',routes.e2ee);app.get('/download-zip/:code',routes.zip);
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  const base='http://127.0.0.1:'+server.address().port;
  const idle=async()=>{for(let i=0;i<100&&admission.active;i++)await delay(10);assert.equal(admission.active,0);};
  try{
    for(let i=0;i<5;i++)assert.equal((await fetch(base+'/download/NONE/0')).status,404);
    assert.equal((await fetch(base+'/download/OLD1/0')).status,410);
    assert.equal((await fetch(base+'/download-e2ee/GOOD/0')).status,400);
    const head=await fetch(base+'/download/GOOD/0',{method:'HEAD'});assert.equal(head.status,200);assert.equal(Number(head.headers.get('content-length')),data.length);
    const part=await fetch(base+'/download/GOOD/0',{headers:{Range:'bytes=2-5'}});assert.equal(part.status,206);assert.equal(await part.text(),data.subarray(2,6).toString());
    const suffix=await fetch(base+'/download/GOOD/0',{headers:{Range:'bytes=-4'}});assert.equal(await suffix.text(),data.subarray(-4).toString());
    const invalid=await fetch(base+'/download/GOOD/0',{headers:{Range:'bytes=999-'}});assert.equal(invalid.status,416);assert.equal(invalid.headers.get('content-range'),`bytes */${data.length}`);
    for(const route of ['/download/PREP/0','/download/SLOW/0']){
      const controller=new AbortController();const request=fetch(base+route,{signal:controller.signal}).then(async r=>r.arrayBuffer()).catch(()=>{});
      for(let i=0;i<100&&!(route.includes('PREP')?preparing:streamsClosed===0&&admission.active);i++)await delay(10);
      await delay(30);controller.abort();await request;await idle();
      assert.equal(reservations,0);assert.equal(preparing,0);
    }
    assert.equal(streamsClosed,1);
    assert.equal((await fetch(base+'/download/GOOD/0')).status,200);await idle();
  }finally{await new Promise(r=>server.close(r));}
});
