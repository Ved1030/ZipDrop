const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const {spawn, execFile} = require('node:child_process');
const {promisify} = require('node:util');
const {inflateRawSync} = require('node:zlib');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
async function freePort() {
  const server = net.createServer(); await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port; await new Promise(r => server.close(r)); return port;
}
function unzipOne(zip) {
  const central = zip.indexOf(Buffer.from([0x50,0x4b,0x01,0x02])); assert.ok(central >= 0);
  const method = zip.readUInt16LE(central+10), size = zip.readUInt32LE(central+20), offset = zip.readUInt32LE(central+42);
  const start = offset + 30 + zip.readUInt16LE(offset+26) + zip.readUInt16LE(offset+28);
  const data = zip.subarray(start, start+size); return method === 8 ? inflateRawSync(data) : data;
}
test('isolated HTTP server preserves shares, bytes, ranges and slots for 1,000 recipients', {timeout:120000}, async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zipdrop-download-test-'));
  const port = await freePort(), base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['server.js'], {cwd:path.resolve(__dirname,'..'), windowsHide:true, env:{...process.env,
    DOTENV_CONFIG_PATH:path.join(root,'no-env'), NODE_ENV:'test', REQUIRE_DURABLE_STORE:'false', MONGO_URI:'invalid',
    PORT:String(port), STORAGE_ROOT:root, MIN_FREE_DISK_BYTES:'0', STORAGE_QUOTA:'100000000',
    ENCRYPTION_MASTER_KEY:crypto.randomBytes(32).toString('base64'), MAX_CONCURRENT_DOWNLOADS:'5',
    RATE_CODE_FAILURE_MAX:'10000', RATE_LOOKUP_MAX:'10000', RATE_DOWNLOAD_MAX:'10000',
  }, stdio:['ignore','pipe','pipe']});
  let output = '', peakRss = 0, peakFds = null, peakHandles = null, serverCpuSeconds = null, samples = 0, cpuSeconds = null;
  const ticks = process.platform === 'linux' ? Number((await promisify(execFile)('getconf',['CLK_TCK'])).stdout.trim()) : null;
  const capture = data => { output = (output + data).slice(-16000); };
  child.stdout.on('data', capture); child.stderr.on('data', capture);
  let sampling = false;
  const sample = async () => {
    if (sampling || !child.pid || child.exitCode !== null) return; sampling = true;
    try {
      if (process.platform === 'win32') {
        const {stdout} = await promisify(execFile)('powershell', ['-NoProfile','-Command', `Get-Process -Id ${child.pid} | Select-Object WorkingSet64,CPU,Handles | ConvertTo-Json -Compress`], {windowsHide:true});
        const stats=JSON.parse(stdout.trim());
        peakRss = Math.max(peakRss, stats.WorkingSet64 || 0);
        peakHandles = Math.max(peakHandles || 0, stats.Handles || 0);
        serverCpuSeconds = Math.max(serverCpuSeconds || 0, stats.CPU || 0);
      } else if (process.platform === 'linux') {
        const status = fs.readFileSync(`/proc/${child.pid}/status`,'utf8');
        peakRss = Math.max(peakRss, Number(/VmRSS:\s+(\d+)/.exec(status)?.[1] || 0)*1024);
        peakFds = Math.max(peakFds || 0, fs.readdirSync(`/proc/${child.pid}/fd`).length);
        const stat=fs.readFileSync(`/proc/${child.pid}/stat`,'utf8').split(')').pop().trim().split(/\s+/);
        if(ticks>0)serverCpuSeconds=(Number(stat[11])+Number(stat[12]))/ticks;
      }
      samples++;
    } catch {} finally { sampling = false; }
  };
  const timer = setInterval(() => void sample(), 1000); timer.unref();
  const cpu = process.cpuUsage(), started = Date.now();
  try {
    let ready = false;
    for (let i=0;i<150;i++) { try { if ((await fetch(base+'/health')).ok) { ready=true; break; } } catch {} if (child.exitCode !== null) break; await sleep(100); }
    assert.ok(ready, 'Local backend did not start: '+output);
    const data = crypto.randomBytes(65536), form = new FormData();
    form.append('files', new Blob([data],{type:'application/octet-stream'}), 'fixture.bin');
    const upload = await fetch(base+'/upload',{method:'POST',body:form});
    const body = await upload.json(); assert.equal(upload.status, 200, JSON.stringify(body));
    const code = body.code; assert.match(code,/^[A-Z0-9]{4}$/);
    for (let i=0;i<5;i++) assert.equal((await fetch(base+'/download/ZZZZ/0')).status,404);
    assert.equal((await fetch(base+'/download-e2ee/invalid/0')).status,400);
    const head = await fetch(base+`/download/${code}/0`,{method:'HEAD'});
    assert.equal(head.status,200); assert.equal(Number(head.headers.get('content-length')),data.length);
    const full = await fetch(base+`/download/${code}/0`); assert.equal(full.status,200);
    assert.equal(sha(Buffer.from(await full.arrayBuffer())),sha(data));
    // Authenticated at-rest encryption cannot be safely ranged before verification.
    const encryptedRange = await fetch(base+`/download/${code}/0`,{headers:{Range:'bytes=0-9'}});
    assert.equal(encryptedRange.status,200); assert.equal(encryptedRange.headers.get('accept-ranges'),'none');
    assert.equal(sha(Buffer.from(await encryptedRange.arrayBuffer())),sha(data));
    const zip = await fetch(base+`/download-zip/${code}`); assert.equal(zip.status,200);
    assert.equal(sha(unzipOne(Buffer.from(await zip.arrayBuffer()))),sha(data));
    const e2ee = await fetch(base+'/upload-e2ee',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({files:[{
      header:Buffer.from('header').toString('base64url'), chunks:[data.toString('base64url')], chunkCount:1,
      fileName:'encrypted.bin',fileSize:data.length,mimeType:'application/octet-stream',
    }]})});
    const encrypted = await e2ee.json(); assert.equal(e2ee.status,200,JSON.stringify(encrypted));
    const wrong = await fetch(base+`/download/${encrypted.code}/0`); assert.equal(wrong.status,400);
    const ciphertext = await fetch(base+`/download-e2ee/${encrypted.code}/0`);
    assert.equal(ciphertext.status,200); assert.deepEqual(Buffer.from(await ciphertext.arrayBuffer()),Buffer.concat([Buffer.from('header'),data]));
    let next = 0, complete = 0; const startTransfer = Date.now();
    await Promise.all(Array.from({length:3},async()=>{
      while (next++ < 1000) {
        const response = await fetch(base+`/download/${code}/0`); assert.equal(response.status,200);
        assert.equal(sha(Buffer.from(await response.arrayBuffer())),sha(data)); complete++;
      }
    }));
    assert.equal(complete,1000);
    let health;
    for (let i=0;i<100;i++) {
      health = await (await fetch(base+'/health/concurrency')).json();
      if (!health.downloads.active && !health.downloads.queued) break;
      await sleep(20);
    }
    assert.equal(health.downloads.active,0); assert.equal(health.downloads.queued,0);
    await sample(); const usage = process.cpuUsage(cpu); cpuSeconds = (usage.user+usage.system)/1e6;
    console.log(JSON.stringify({logicalRecipients:complete,successRate:1,transferSeconds:(Date.now()-startTransfer)/1000,
      totalSeconds:(Date.now()-started)/1000,serverPeakRssBytes:peakRss || null,serverPeakFds:peakFds,
      serverPeakHandles:peakHandles,serverCpuSeconds,harnessCpuSeconds:cpuSeconds,resourceSamples:samples,
      bytesTransferred:complete*data.length,bytesPerSecond:Math.round(complete*data.length/((Date.now()-startTransfer)/1000)),downloads:health.downloads}));
  } finally {
    clearInterval(timer); child.kill();
    await new Promise(r => { if (child.exitCode !== null) r(); else child.once('exit',r); });
    fs.rmSync(root,{recursive:true,force:true});
  }
});
