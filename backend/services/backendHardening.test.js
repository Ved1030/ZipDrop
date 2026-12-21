const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { once } = require('node:events');
const express = require('express');
const { createRateLimiter, configureProxy, ipKey, rateMiddleware, createBackendRateGuard } = require('./backendSecurity');
const { createPasswordAttemptGuard } = require('./passwordAttempts');
const { ConcurrencyLimiter } = require('../utils/concurrencyLimiter');
const { managedSpawn } = require('../utils/jobContext');
const { createProcessingGuard } = require('./processingGuard');
const { createToolUploads } = require('./toolUploads');
const { attachment, sanitizeDownloadFilename, downloadHeaders } = require('../utils/downloadFilename');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function server(app) {
  const instance = http.createServer(app); await new Promise(r => instance.listen(0, '127.0.0.1', r));
  return { port: instance.address().port, close: async () => { instance.closeAllConnections(); await new Promise(r => instance.close(r)); } };
}
const request = (port, route, headers = {}, method = 'GET', body) => new Promise((resolve, reject) => {
  const req = http.request({ hostname: '127.0.0.1', port, path: route, method, headers }, res => {
    let data = ''; res.on('data', b => data += b); res.on('end', () => resolve({ status: res.statusCode, data, headers: res.headers }));
  }); req.once('error', reject); req.end(body);
});

test('bounded rate store resets, expires and fails closed at capacity; IPv6 /64 cannot rotate identities', () => {
  let time = 1000; const check = createRateLimiter(1000, 2, 2000, { maxEntries: 2, now: () => time });
  try {
    assert.ok(check('192.0.2.1').allowed); assert.ok(check('::ffff:192.0.2.1').allowed);
    assert.equal(check('192.0.2.1').allowed, false);
    assert.ok(check('192.0.2.2').allowed); assert.equal(check('192.0.2.3').allowed, false); assert.equal(check.size(), 2);
    time += 3000; check.sweep(); assert.equal(check.size(), 0); assert.ok(check('192.0.2.1').allowed);
    assert.equal(ipKey('2001:db8:1:2::1'), ipKey('2001:db8:1:2::9999'));
  } finally { check.close(); }
});

test('untrusted proxy spoofing is ignored; trusted proxy accepts only one validated client address', async () => {
  for (const trust of ['', 'loopback']) {
    const app = express(); configureProxy(app, trust); app.get('/', (req,res) => res.json({ ip: req.ip, socketIP: app.locals.clientAddress(req) }));
    const s = await server(app);
    try {
      const a = await request(s.port, '/', { 'x-forwarded-for':'198.51.100.7', 'cf-connecting-ip':'203.0.113.99' });
      assert.equal(JSON.parse(a.data).ip, trust ? '198.51.100.7' : '127.0.0.1');
      assert.equal((await request(s.port, '/', { 'x-forwarded-for':'198.51.100.7, 203.0.113.9' })).status, trust ? 400 : 200);
      const cf = await request(s.port, '/', { 'cf-connecting-ip':'203.0.113.99' }); assert.equal(JSON.parse(cf.data).ip, '127.0.0.1');
    } finally { await s.close(); }
  }
});

test('rate rejection is HTTP 429 with Retry-After before request parsing', async () => {
  const check = createRateLimiter(1000, 1); let parsed = 0;
  const app = express(); app.use(rateMiddleware(check, 'test')); app.use((_req,_res,next) => { parsed++; next(); }); app.post('/', (_req,res) => res.end('ok'));
  const s = await server(app);
  try { assert.equal((await request(s.port,'/',{},'POST')).status,200); const r = await request(s.port,'/',{},'POST'); assert.equal(r.status,429); assert.ok(Number(r.headers['retry-after']) >= 1); assert.equal(parsed,1); }
  finally { check.close(); await s.close(); }
});

test('all endpoint families enforce the same limit for case variants, trailing slashes and HEAD', async () => {
  const routes={SHARE:['POST','/upload'],SHARE_CONTROL:['POST','/upload-session'],CONVERSION:['POST','/convert/pdf-to-word'],COMPRESSION:['POST','/compress/png'],BACKGROUND:['POST','/image-tools/remove-background'],CHUNK:['POST','/upload-chunk/session/0'],LOOKUP:['GET','/receive/ABCD'],DOWNLOAD:['GET','/download-zip/ABCD'],DIAGNOSTIC:['GET','/health/word-to-pdf-diagnostic']};
  for(const [group,[method,route]]of Object.entries(routes)){
    const env=`RATE_${group}_MAX`, previous=process.env[env];let guard;
    try{process.env[env]='1';guard=createBackendRateGuard();}finally{if(previous===undefined)delete process.env[env];else process.env[env]=previous;}
    const app=express();app.use(guard);app.use((_req,res)=>res.end('ok'));const s=await server(app);
    try{assert.equal((await request(s.port,route,{},method)).status,200,group);assert.equal((await request(s.port,route.toUpperCase()+'/',{},method==='GET'?'HEAD':method)).status,429,group);}
    finally{await s.close();}
  }
});

test('failed codes share one bounded budget across receive/download variants and successful known codes cannot reset it', async () => {
  const app = express(), guard = createBackendRateGuard(); app.use(guard);
  app.get('/receive/:code', (req,res) => res.status(req.params.code === 'GOOD' ? 200 : 404).end());
  app.get('/receive-text-e2ee/:code', (_req,res) => res.status(404).end());
  app.get('/download-zip/:code', (_req,res) => res.status(404).end());
  const s = await server(app);
  try {
    for (let i=0;i<10;i++) assert.equal((await request(s.port, i%2 ? '/download-zip/FAIL' : '/receive-text-e2ee/FAIL')).status,404);
    assert.equal((await request(s.port,'/receive/GOOD')).status,429);
    assert.equal(guard.codeAttempt('127.0.0.1').allowed,false);
  } finally { await s.close(); }
});

test('password attempt journal survives middleware restart, resets and contains no addresses/passwords', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'zipdrop-abuse-test-')), file = path.join(root,'attempts.json'); let time = 1000;
  try {
    const check = async () => {
      const app=express(); app.use(createPasswordAttemptGuard({ file, max:2, globalMax:5, now:()=>time, windowMs:1000 })); app.post('/',(_req,res)=>res.end('ok')); const s=await server(app);
      try { return await request(s.port,'/',{},'POST'); } finally { await s.close(); }
    };
    assert.equal((await check()).status,200); assert.equal((await check()).status,200); assert.equal((await check()).status,429);
    assert.ok(!fs.readFileSync(file,'utf8').includes('127.0.0.1')); time += 1100; assert.equal((await check()).status,200);
    fs.writeFileSync(file,'invalid'); assert.equal((await check()).status,503);
  } finally { assert.ok(root.startsWith(os.tmpdir()+path.sep)); fs.rmSync(root,{recursive:true,force:true}); }
});

test('queue capacity, waiting deadline, queued cancellation and recovery are bounded', async () => {
  const limiter=new ConcurrencyLimiter({maxConcurrent:1,maxQueue:1,queueTimeout:40,timeout:1000,name:'test-queue'});
  let release; const active=limiter.run(()=>new Promise(r=>release=r)); const waiting=limiter.run(()=>assert.fail('expired job ran')).catch(e=>e);
  await assert.rejects(limiter.run(()=>{}),{code:'QUEUE_FULL'}); assert.equal((await waiting).code,'QUEUE_TIMEOUT');
  const controller=new AbortController(); const cancelled=limiter.run(()=>assert.fail('cancelled job ran'),controller.signal).catch(e=>e); controller.abort(); await cancelled;
  release(); await active; assert.equal(await limiter.run(()=>7),7); assert.equal(limiter.getStatus().running,0); assert.equal(limiter.getStatus().queued,0);
});

test('processing timeout aborts work but cannot release a noncooperative task until it settles', async () => {
  const limiter=new ConcurrencyLimiter({maxConcurrent:1,maxQueue:1,queueTimeout:1000,timeout:30,name:'test-timeout'});
  let release; const active=limiter.run(()=>new Promise(r=>release=r)).catch(e=>e); await sleep(60);
  assert.equal(limiter.getStatus().running,1); let started=false; const next=limiter.run(()=>{started=true;}); assert.equal(started,false);
  release(); assert.equal((await active).code,'PROCESSING_TIMEOUT'); await next; assert.equal(limiter.getStatus().running,0);
});

test('cancellation kills the actual job subprocess tree before processing slot recovery', async () => {
  const limiter=new ConcurrencyLimiter({maxConcurrent:1,maxQueue:1,queueTimeout:2000,timeout:5000,name:'test-process'}), controller=new AbortController();
  let child, grandchild, ready;
  const began=new Promise(r=>ready=r);
  const active=limiter.run(async () => {
    child=managedSpawn(process.execPath,['-e',`const c=require('child_process').spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'}); console.log(c.pid); setInterval(()=>{},1000);`],{stdio:['ignore','pipe','ignore']});
    child.stdout.once('data',data=>{grandchild=Number(data.toString().trim());ready();}); await once(child,'close');
  },controller.signal).catch(e=>e);
  await began; assert.ok(grandchild>0); controller.abort(); await active;
  for(let i=0;i<50;i++){try{process.kill(grandchild,0);await sleep(10);}catch{break;}}
  assert.throws(()=>process.kill(grandchild,0)); assert.notEqual(child.exitCode===null&&child.signalCode===null,true); assert.equal(limiter.getStatus().running,0);
  assert.equal(await limiter.run(()=>42),42);
});

test('download filename sanitization blocks header injection, paths and control characters while retaining Unicode', async () => {
  assert.equal(sanitizeDownloadFilename('../../folder/test.pdf'),'test.pdf');
  const value=attachment('report\r\nX-Evil: yes".pdf'); assert.ok(!/[\r\n]/.test(value)); http.validateHeaderValue('Content-Disposition',value);
  assert.match(attachment('café.pdf'),/filename\*=UTF-8''caf%C3%A9.pdf/);
  const app=express();app.use(downloadHeaders);app.get('/',(_req,res)=>res.set('Content-Disposition','attachment; filename="folder/café.pdf"').end('ok'));const s=await server(app);
  try{const r=await request(s.port,'/');assert.match(r.headers['content-disposition'],/caf%C3%A9.pdf/);assert.ok(!r.headers['content-disposition'].includes('folder/'));}finally{await s.close();}
});

test('HTTP processing admission queues before disk parsing and disconnect kills worker before input cleanup', async () => {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'zipdrop-guard-test-'));
  const guard=createProcessingGuard({maxConcurrent:1,maxQueue:1,queueTimeout:1000,timeout:5000});
  const uploads=createToolUploads({profiles:{'/convert/test':{fileBytes:1024,totalBytes:1024,files:1,mode:'path',fields:1,fieldBytes:64}},quota:{MAX_CONCURRENT_UPLOADS:3,UPLOAD_TIMEOUT:1000,async reserveQuota(){return 'test';},async settleUploadReservation(){}},tempManager:{baseDir:root,generateTempWorkDir:()=>fs.mkdtempSync(path.join(root,'work-'))}});
  const app=express();app.use(guard);let ready, child;const started=new Promise(r=>ready=r);
  app.post('/convert/test',uploads.single('file'),uploads.wrap(async(req,res)=>{
    child=managedSpawn(process.execPath,['-e','console.log("ready");setInterval(()=>{},1000)'],{stdio:['ignore','pipe','ignore']});
    await once(child.stdout,'data');ready();await once(child,'close');assert.ok(fs.existsSync(req.file.path));if(!res.destroyed)res.end('ok');
  }));
  const s=await server(app), body='--test\r\nContent-Disposition: form-data; name="file"; filename="a.bin"\r\n\r\nhello\r\n--test--\r\n';
  const send=()=>{const r=http.request({hostname:'127.0.0.1',port:s.port,path:'/convert/test',method:'POST',headers:{'content-type':'multipart/form-data; boundary=test'}},res=>res.resume());r.on('error',()=>{});r.end(body);return r;};
  try{
    const first=send();await started;const second=send();await sleep(30);assert.equal(guard.limiter.getStatus().queued,1);assert.equal(uploads.getState().active,1);assert.equal(fs.readdirSync(root).length,1);
    const rejected=await request(s.port,'/convert/test',{'content-type':'multipart/form-data; boundary=test'},'POST',body);assert.equal(rejected.status,503);
    second.destroy();await sleep(30);assert.equal(guard.limiter.getStatus().queued,0);first.destroy();
    for(let i=0;i<200&&(guard.limiter.getStatus().running||uploads.getState().active);i++)await sleep(10);
    assert.equal(guard.limiter.getStatus().running,0);assert.equal(uploads.getState().active,0);assert.deepEqual(fs.readdirSync(root),[]);
  }finally{await s.close();assert.ok(root.startsWith(os.tmpdir()+path.sep));fs.rmSync(root,{recursive:true,force:true});}
});
