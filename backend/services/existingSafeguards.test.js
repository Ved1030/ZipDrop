const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

test('actual expiry cleanup retains failed records and removes them only after successful physical deletion', async () => {
  const source=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8');
  const code=source.slice(source.indexOf('async function cleanupExpiredFiles()'),source.indexOf('async function cleanupOrphanedLocalFiles()'));
  const record={file_id:'TEST',expiry_time:new Date(0)}, updates=[];let deleted=0, fail=true;
  const context=vm.createContext({Date,console:{log(){},error(){}},CLEANUP_INTERVAL_MS:30000,
    store:{find:async()=>[record],updateOne:async(_query,value)=>updates.push(value),deleteOne:async()=>{deleted++;return{deletedCount:1};}},
    collectShareStorageKeys:async()=>['fixture-key'],fileExists:async()=>true,deleteFile:async()=>!fail,
  });
  vm.runInContext('let cleanupRunning=false;\n'+code+'\nglobalThis.cleanup=cleanupExpiredFiles;',context);
  const first=await context.cleanup();assert.equal(first.deletedCount,0);assert.equal(deleted,0);assert.equal(updates.length,1);assert.equal(updates[0].$set.cleanup_last_error,'PHYSICAL_DELETE_FAILED');
  fail=false;const second=await context.cleanup();assert.equal(second.deletedCount,1);assert.equal(deleted,1);assert.equal(record.expiry_time.getTime(),0);
});

test('existing browser ZIP safeguards reject oversized directories, encrypted entries, expansion bombs and unsafe paths', async () => {
  const frontend=path.join(__dirname,'../../frontend');
  const ts=require(path.join(frontend,'node_modules/typescript'));
  const load=name=>{
    const code=ts.transpileModule(fs.readFileSync(path.join(frontend,name),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
    const result={};vm.runInNewContext(code,{exports:result,require:id=>require(require.resolve(id,{paths:[frontend]})),Uint8Array,DataView,TextDecoder,TextEncoder,Blob,URL,crypto:require('node:crypto').webcrypto,console});return result;
  };
  const zip=load('lib/utility/zipDirectory.ts');
  const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(4097,8);end.writeUInt16LE(4097,10);
  assert.equal(await zip.readZipDirectory(new Blob([end])),undefined);
  await assert.rejects(zip.readZipEntry(new Blob([]),{flags:1,size:0,compressed:0,method:0,name:'a'}),/Password-protected/);
  await assert.rejects(zip.readZipEntry(new Blob([]),{flags:0,size:70*1024*1024,compressed:1,method:8,name:'a'}),/exceeds safe extraction limits/);
  await assert.rejects(zip.readZipEntry(new Blob([]),{flags:0,size:1,compressed:1,method:99,name:'a'}),/Unsupported ZIP compression method/);
  const source=fs.readFileSync(path.join(frontend,'lib/utility/zipArchive.ts'),'utf8');
  const match=source.match(/export function validateArchivePath[\s\S]*?\n\}/);assert.ok(match);
  const validate=ts.transpileModule(match[0],{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const exports={};vm.runInNewContext(validate,{exports});
  for(const name of ['../escape.txt','folder/../../escape.txt','folder/./escape.txt'])assert.throws(()=>exports.validateArchivePath(name));
  assert.equal(exports.validateArchivePath('/absolute.txt'),'absolute.txt');
  assert.equal(exports.validateArchivePath('folder/document.txt'),'folder/document.txt');
});
