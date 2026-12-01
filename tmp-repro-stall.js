const crypto=require('crypto');
const fs=require('fs');
const os=require('os');
const path=require('path');
const {MongoMemoryServer}=require('mongodb-memory-server');
const {spawn}=require('child_process');
const net=require('net');
(async()=>{
  const storageRoot=fs.mkdtempSync(path.join(os.tmpdir(),'zd-stall-'));
  const mongo=await MongoMemoryServer.create(); const uri=mongo.getUri();
  const port=await new Promise(r=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});
  const env={...process.env,MONGO_URI:uri,STORAGE_ROOT:storageRoot,PORT:String(port),NODE_ENV:'test',ENABLE_TEST_ENDPOINTS:'true',STORAGE_QUOTA:String(64*1024*1024),MIN_FREE_DISK_BYTES:'1048576',MAX_FILE_SIZE:String(10*1024*1024),MAX_CONCURRENT_UPLOADS:'20'};
  for (const k of ['SUPABASE_URL','SUPABASE_KEY','SUPABASE_SERVICE_KEY','SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY','DATABASE_URL','REDIS_URL']) delete env[k];
  const backend=spawn(process.execPath,['server.js'],{cwd:path.join(process.cwd(),'backend'),env,stdio:['ignore','pipe','pipe']});
  let logs=''; backend.stdout.on('data',d=>{logs+=d; process.stdout.write('OUT:'+d)}); backend.stderr.on('data',d=>{logs+=d; process.stderr.write('ERR:'+d)});
  for(let i=0;i<240;i++){try{const r=await fetch(`http://127.0.0.1:${port}/health`); if(r.ok) break;}catch{} await new Promise(r=>setTimeout(r,250));}
  console.log('backend ready',port);
  const items=Array.from({length:7},(_,i)=>{const buf=crypto.randomBytes(10*1024*1024); const form=new FormData(); form.append('files',new Blob([buf]),`q${i}.bin`); return {i,form};});
  const t0=Date.now();
  const results=await Promise.all(items.map(async (it)=>{
    const ac=new AbortController(); const to=setTimeout(()=>ac.abort(),120000);
    try{
      console.log('start',it.i,Date.now()-t0);
      const r=await fetch(`http://127.0.0.1:${port}/upload`,{method:'POST',body:it.form,signal:ac.signal,duplex:'half'});
      clearTimeout(to); const b=await r.text(); console.log('done',it.i,r.status,Date.now()-t0,b.slice(0,120)); return {i:it.i,status:r.status};
    }catch(e){clearTimeout(to); console.log('err',it.i,e.name,e.cause?.code,Date.now()-t0); return {i:it.i,err:e.name,code:e.cause?.code};}
  }));
  console.log('summary',results);
  try{const h=await fetch(`http://127.0.0.1:${port}/health`); console.log('health',h.status);}catch(e){console.log('health err',e.message)}
  backend.kill('SIGTERM'); await new Promise(r=>setTimeout(r,1000)); await mongo.stop(); fs.rmSync(storageRoot,{recursive:true,force:true});
})().catch(e=>{console.error(e); process.exit(1);});
