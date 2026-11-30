
const { MongoMemoryServer } = require(require('path').join(process.cwd(),'backend','node_modules','mongodb-memory-server'));
const mongoose = require(require('path').join(process.cwd(),'backend','node_modules','mongoose'));
const { spawn } = require('child_process');
const fs=require('fs'); const path=require('path'); const crypto=require('crypto');
(async ()=>{
  const mongo = await MongoMemoryServer.create();
  const uri = mongo.getUri('file-sharing-v5-test');
  const storage = path.join(process.cwd(), 'tmp-test', 'storage2');
  fs.mkdirSync(storage,{recursive:true});
  const master = crypto.randomBytes(32).toString('base64');
  const env = { ...process.env, PORT:'5056', MONGO_URI:uri, NODE_ENV:'test', REQUIRE_DURABLE_STORE:'true',
    STORAGE_ROOT:storage, ENCRYPTION_MASTER_KEY: master,
    MAX_FILE_SIZE:'1000000000', STORAGE_QUOTA:'100000000000', MIN_FREE_DISK_BYTES:'1000000',
    SHARE_EXPIRY_MS:'900000', CLEANUP_INTERVAL:'30000', MAX_CONCURRENT_UPLOADS:'3', MAX_CONCURRENT_DOWNLOADS:'5' };
  const srv = spawn(process.execPath, ['server.js'], { cwd: path.join(process.cwd(),'backend'), env, stdio:['ignore','pipe','pipe'] });
  srv.stdout.on('data',d=>process.stdout.write('[srv] '+d));
  srv.stderr.on('data',d=>process.stderr.write('[srv-err] '+d));
  await new Promise(r=>setTimeout(r,5000));
  const base='http://127.0.0.1:5056';
  const fd = new FormData(); fd.append('files', new Blob([Buffer.from('hello world')]), 'hello.txt');
  let up = await fetch(base+'/upload',{method:'POST',body:fd});
  const j = await up.json(); console.log('up', up.status, j);
  await mongoose.connect(uri);
  const doc = await mongoose.connection.db.collection('files').findOne({file_id:j.code});
  console.log('doc', JSON.stringify({file_id:doc.file_id, internal_id:doc.internal_id, e2ee:doc.e2ee, is_encrypted:doc.is_encrypted, files:doc.files.map(f=>({has_enc:!!f.enc_file_name, aad:f.aad_version, enc:f.encryption_version, keyhash:!!f.storage_key_hash}))}));
  const { decrypt } = require(path.join(process.cwd(),'backend','services','encryption'));
  const { fileMetadataAadCandidatesForIds } = require(path.join(process.cwd(),'backend','services','aad'));
  process.env.ENCRYPTION_MASTER_KEY = master;
  const entry=doc.files[0];
  const ids=[doc.internal_id,doc.file_id];
  const cands=fileMetadataAadCandidatesForIds(ids, entry.enc_file_url);
  console.log('ids', ids, 'cands', cands.length);
  for(const c of cands){
    try {
      const name=(await decrypt(Buffer.from(entry.enc_file_name,'base64'), c.name)).toString('utf8');
      const url=(await decrypt(Buffer.from(entry.enc_file_url,'base64'), c.url)).toString('utf8');
      console.log('ok', c.legacy, name, url);
    } catch(e){ console.log('fail', c.legacy, e.code||e.message); }
  }
  srv.kill(); await mongoose.disconnect(); await mongo.stop();
})().catch(e=>{ console.error(e); process.exit(1); });
