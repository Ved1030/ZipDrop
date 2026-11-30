
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { MongoMemoryServer } = require(path.join(process.cwd(),'backend','node_modules','mongodb-memory-server'));
(async ()=>{
  const mongo = await MongoMemoryServer.create();
  const uri = mongo.getUri('file-sharing-v5-test');
  const storage = path.join(process.cwd(), 'tmp-test', 'storage');
  fs.mkdirSync(storage,{recursive:true});
  const env = { ...process.env,
    PORT:'5055', MONGO_URI:uri, NODE_ENV:'test', REQUIRE_DURABLE_STORE:'true',
    STORAGE_ROOT:storage, ENCRYPTION_MASTER_KEY: crypto.randomBytes(32).toString('base64'),
    MAX_FILE_SIZE:'1000000000', STORAGE_QUOTA:'100000000000', MIN_FREE_DISK_BYTES:'1000000',
    SHARE_EXPIRY_MS:'900000', CLEANUP_INTERVAL:'30000', MAX_CONCURRENT_UPLOADS:'3', MAX_CONCURRENT_DOWNLOADS:'5'
  };
  const srv = spawn(process.execPath, ['server.js'], { cwd: path.join(process.cwd(),'backend'), env, stdio:['ignore','pipe','pipe'] });
  srv.stdout.on('data',d=>process.stdout.write('[srv] '+d));
  srv.stderr.on('data',d=>process.stderr.write('[srv-err] '+d));
  await new Promise(r=>setTimeout(r,4000));
  const base='http://127.0.0.1:5055';
  async function json(res){const t=await res.text(); try{return JSON.parse(t)}catch{return {text:t}}}
  const fd = new FormData();
  fd.append('files', new Blob([Buffer.from('hello world')]), 'hello.txt');
  let up = await fetch(base+'/upload',{method:'POST',body:fd});
  console.log('upload', up.status, await json(up));
  const fd2 = new FormData();
  fd2.append('files', new Blob([Buffer.from('a')]), 'a.txt');
  fd2.append('files', new Blob([Buffer.from('b')]), 'b.bin');
  up = await fetch(base+'/upload',{method:'POST',body:fd2});
  const up2 = await json(up); console.log('upload2', up.status, up2.code, up2.files?.length);
  const sha=(b)=>crypto.createHash('sha256').update(b).digest('hex');
  if(up2.code){
    let r = await fetch(base+'/api/receive/'+up2.code); const rj=await r.json(); console.log('receive_api', r.status, rj.type, rj.files?.length);
    r = await fetch(base+'/api/download/'+up2.code+'/0'); const b0=Buffer.from(await r.arrayBuffer()); console.log('dl0', r.status, b0.toString(), sha(b0));
    r = await fetch(base+'/api/download-zip/'+up2.code); const zb=Buffer.from(await r.arrayBuffer()); console.log('zip', r.status, r.headers.get('content-type'), zb.length);
    // zip verified by size/content-type in smoke test
  }
  const tr = await fetch(base+'/api/share-text',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:'hello text'})});
  const tj = await json(tr); console.log('text', tr.status, tj);
  if(tj.code){ const rr=await fetch(base+'/api/receive/'+tj.code); console.log('text-recv', rr.status, await json(rr)); }
  srv.kill(); await mongo.stop();
})().catch(e=>{ console.error(e); process.exit(1); });
