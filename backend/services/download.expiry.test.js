const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {randomBytes}=require('node:crypto');
const {mkdtemp,rm}=require('node:fs/promises');
const {tmpdir}=require('node:os');
const path=require('node:path');
const net=require('node:net');
const {setTimeout:delay}=require('node:timers/promises');

test('real encrypted share expires and can be deleted in isolated storage',{timeout:30000},async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'zipdrop-expiry-'));
  const socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));
  const port=socket.address().port;await new Promise(r=>socket.close(r));
  const child=spawn(process.execPath,['server.js'],{cwd:path.resolve(__dirname,'..'),windowsHide:true,
    env:{...process.env,NODE_ENV:'test',DOTENV_CONFIG_PATH:path.join(root,'no-env'),
      ENABLE_TEST_ENDPOINTS:'true',REQUIRE_DURABLE_STORE:'false',MONGO_URI:'invalid',
      PORT:String(port),STORAGE_ROOT:root,MIN_FREE_DISK_BYTES:'0',STORAGE_QUOTA:'10000000',
      SHARE_EXPIRY_MS:'1500',ENCRYPTION_MASTER_KEY:randomBytes(32).toString('base64')},
    stdio:['ignore','pipe','pipe']});
  let output='';const capture=d=>output=(output+d).slice(-5000);
  child.stdout.on('data',capture);child.stderr.on('data',capture);
  const base='http://127.0.0.1:'+port;
  try {
    let ready=false;
    for(let i=0;i<150;i++){try{if((await fetch(base+'/health')).ok){ready=true;break;}}catch{}await delay(100);}
    assert.ok(ready,'Local backend did not start: '+output);
    const form=new FormData();form.append('files',new Blob(['expiry fixture']),'fixture.txt');
    const upload=await fetch(base+'/upload',{method:'POST',body:form});
    assert.equal(upload.status,200);const {code}=await upload.json();
    assert.equal(await (await fetch(base+'/download/'+code+'/0')).text(),'expiry fixture');
    await delay(1600);
    assert.equal((await fetch(base+'/download/'+code+'/0')).status,410);
    const deletion=await fetch(base+'/test/delete-share/'+code,{method:'POST'});
    assert.equal(deletion.status,200);assert.equal((await deletion.json()).success,true);
    assert.equal((await fetch(base+'/download/'+code+'/0')).status,404);
    const health=await (await fetch(base+'/health/concurrency')).json();
    assert.equal(health.downloads.active,0);assert.equal(health.downloads.queued,0);
  } finally {
    child.kill();await new Promise(r=>child.exitCode!==null?r():child.once('exit',r));
    await rm(root,{recursive:true,force:true});
  }
});
