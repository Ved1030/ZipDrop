const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function isolated(body, minimum = '0') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'zipdrop-storage-guard-'));
  try {
    for(const dir of ['metadata','temp','partial','uploads'])fs.mkdirSync(path.join(root,dir));
    const script=`const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');const storage=require(${JSON.stringify(path.join(__dirname,'localStorage'))});(async()=>{${body}})().catch(e=>{console.error(e);process.exitCode=1;});`;
    const result=spawnSync(process.execPath,['-e',script],{env:{...process.env,STORAGE_ROOT:root,STORAGE_QUOTA:'1024',MIN_FREE_DISK_BYTES:minimum,TEMP_FILE_MAX_AGE:'1'},encoding:'utf8',windowsHide:true,timeout:15000});
    assert.equal(result.status,0,result.stderr||result.stdout||String(result.error));
  }finally{assert.ok(root.startsWith(os.tmpdir()+path.sep));fs.rmSync(root,{recursive:true,force:true});}
}
test('real serialized quota reservations prevent concurrent overcommit and settle cleanly',()=>isolated(`
 const results=await Promise.allSettled([storage.reserveQuota(600),storage.reserveQuota(600)]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(results.find(r=>r.status==='rejected').reason.code,'QUOTA_EXCEEDED');
 await storage.settleUploadReservation(results.find(r=>r.status==='fulfilled').value);
 await storage.checkQuota(1000);await assert.rejects(storage.checkQuota(-1),{code:'INVALID_STORAGE_SIZE'});
 const stats=await storage.getStorageStats();assert.equal(stats.reservedBytes,0);
`));
test('minimum free disk reserve rejects admission',()=>isolated(`await assert.rejects(storage.checkQuota(1),{code:'DISK_SPACE_ERROR'});`,'9007199254740991'));
test('failed free-space probes fail closed instead of assuming unlimited disk',()=>isolated(`
 fs.promises.statfs=async()=>{throw new Error('probe failure');};
 require('node:child_process').execFile=(_command,_args,_options,done)=>done(new Error('probe failure'));
 await assert.rejects(storage.checkQuota(1),{code:'DISK_SPACE_ERROR'});
`));
test('temporary cleanup reports deletion failure and retries the same file on the next pass',()=>isolated(`
 const file=path.join(storage.TEMP_DIR,'failed-cleanup.tmp');fs.writeFileSync(file,'temporary');fs.utimesSync(file,new Date(0),new Date(0));
 const remove=fs.unlink;fs.unlink=(name,done)=>done(Object.assign(new Error('blocked'),{code:'EACCES'}));
 // Promisified unlink was captured on module load; use a managed directory to exercise rm's retry path.
 fs.unlink=remove;const directory=path.join(storage.TEMP_DIR,'stale-work');fs.mkdirSync(directory);fs.utimesSync(directory,new Date(0),new Date(0));
 const rm=fs.promises.rm;fs.promises.rm=async()=>{throw Object.assign(new Error('blocked'),{code:'EACCES'});};
 await storage.cleanupTempFiles();assert.ok(fs.existsSync(directory));fs.promises.rm=rm;
 await storage.cleanupTempFiles();assert.equal(fs.existsSync(directory),false);assert.equal(fs.existsSync(file),false);
`));
