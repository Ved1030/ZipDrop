/* eslint-disable @typescript-eslint/no-require-imports */
// Isolated production-mode integration test. Build instructions are printed if absent.
const {spawn, execFileSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const crypto = require('node:crypto');
const {MongoMemoryServer} = require('../../backend/node_modules/mongodb-memory-server');
const root = path.resolve(__dirname, '../..'), frontend = path.join(root, 'frontend');
const children = [], proxies = [];
const baseEnv = Object.fromEntries(['PATH','Path','SystemRoot','SYSTEMROOT','WINDIR','HOME','USERPROFILE','TEMP','TMP','LOCALAPPDATA','APPDATA']
  .filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
function start(args, cwd, env) {
  const child = spawn(process.execPath, args, {cwd, env:{...baseEnv,...env}, stdio:'inherit'});
  children.push(child); return child;
}
async function free(port) {
  await new Promise((resolve,reject)=>{const s=net.createServer();s.once('error',reject);s.listen(port,'127.0.0.1',()=>s.close(resolve));});
}
async function ready(url, child) {
  for(let i=0;i<120;i++) {
    if(child.exitCode!==null) throw Error('Local service exited: '+url);
    try {if((await fetch(url)).ok)return;} catch {}
    await new Promise(r=>setTimeout(r,1000));
  }
  throw Error('Local service unavailable: '+url);
}
function proxy(port, target, tls) {
  const server=https.createServer(tls,(req,res)=>{
    const upstream=http.request({host:'127.0.0.1',port:target,path:req.url,method:req.method,headers:req.headers}, r=>{
      res.writeHead(r.statusCode,r.headers);r.pipe(res);
    });
    upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end();});req.pipe(upstream);
  });
  server.on('upgrade',(req,socket,head)=>{
    const upstream=http.request({host:'127.0.0.1',port:target,path:req.url,headers:req.headers});
    upstream.on('upgrade',(res,remote,rest)=>{
      socket.write('HTTP/1.1 '+res.statusCode+' '+res.statusMessage+'\r\n'+
        Object.entries(res.headers).map(([k,v])=>k+': '+v).join('\r\n')+'\r\n\r\n');
      if(rest.length)socket.write(rest); if(head.length)remote.write(head);
      socket.pipe(remote).pipe(socket);socket.on('error',()=>remote.destroy());remote.on('error',()=>socket.destroy());
    });
    upstream.on('error',()=>socket.destroy());upstream.end();
  });
  proxies.push(server);return new Promise((resolve,reject)=>server.once('error',reject).listen(port,'127.0.0.1',resolve));
}
async function main() {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zipdrop-actions-')); let mongo;
  try {
    for(const port of [3510,3511,5517,5518])await free(port);
    if(!fs.existsSync(path.join(frontend,'.next-collab-actions-prod','BUILD_ID')))
      throw Error('Build first with ZIPDROP_BUILD_DIR=.next-collab-actions-prod and NEXT_PUBLIC_API_URL=https://127.0.0.1:5518.');
    execFileSync(process.env.PYTHON_PATH||'python',[path.join(__dirname,'collaboration-test-tls.py'),dir]);
    const cert=path.join(dir,'cert.pem'), tls={cert:fs.readFileSync(cert),key:fs.readFileSync(path.join(dir,'key.pem'))};
    mongo=await MongoMemoryServer.create({instance:{ip:'127.0.0.1'},binary:{systemBinary:process.env.MONGOMS_SYSTEM_BINARY||
      path.join(os.homedir(),'.cache','mongodb-binaries','mongod-x64-win32-8.2.6.exe')}});
    const backend=start(['--require',path.join(__dirname,'collaboration-loopback.cjs'),
      ...(process.argv.includes('--benchmark') ? ['--require',path.join(__dirname,'collaboration-db-timing.cjs')] : []),
      'server.js'],path.join(root,'backend'),{
      NODE_ENV:'production',DOTENV_CONFIG_PATH:path.join(dir,'no-env'),PORT:'5517',MONGO_URI:mongo.getUri(),
      STORAGE_ROOT:dir,MIN_FREE_DISK_BYTES:'0',STORAGE_QUOTA:'100000000000',ENCRYPTION_MASTER_KEY:crypto.randomBytes(32).toString('base64'),
      COLLABORATION_ENABLED:'true',COLLABORATION_PRODUCTION_SERVER_READABLE_ACKNOWLEDGED:'true',
      COLLABORATION_ALLOWED_ORIGINS:'https://www.getzipdrop.com',FRONTEND_ORIGIN:'https://www.getzipdrop.com',CORS_ORIGIN:'https://www.getzipdrop.com'
    });
    await ready('http://127.0.0.1:5517/',backend);
    const next=start(['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3511'],frontend,{
      NODE_ENV:'production',ZIPDROP_BUILD_DIR:'.next-collab-actions-prod',NEXT_PUBLIC_API_URL:'https://127.0.0.1:5518',
      NEXT_PUBLIC_COLLABORATION_ENABLED:'true',NEXT_PUBLIC_COLLABORATION_SERVER_READABLE_ACKNOWLEDGED:'true',NODE_EXTRA_CA_CERTS:cert
    });
    await ready('http://127.0.0.1:3511/editor?type=word',next);
    await proxy(5518,5517,tls);await proxy(3510,3511,tls);
    const test=start([process.argv.includes('--benchmark')?'tests/collaboration-performance.cjs':'tests/collaboration-actions-browser.cjs',...process.argv.slice(2)],frontend,{
      COLLAB_TEST_PRODUCTION:'true',COLLAB_TEST_FRONTEND:'https://www.getzipdrop.com',COLLAB_TEST_BACKEND:'https://127.0.0.1:5518',CHROME_PATH:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'
    });
    const result=await new Promise(resolve=>test.once('exit',resolve));
    if(result!==0)process.exitCode=1;
  } finally {
    for(const server of proxies)server.closeAllConnections();
    for(const server of proxies)server.close();
    for(const child of children.reverse())if(child.exitCode===null&&child.pid){
      const stopped=new Promise(r=>child.once('exit',r));
      if(process.platform==='win32'){try{execFileSync('taskkill',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore'});}catch{child.kill();}}
      else child.kill();
      await stopped;
    }
    if(mongo)await mongo.stop();
    if(path.dirname(dir)===path.resolve(os.tmpdir())&&path.basename(dir).startsWith('zipdrop-actions-'))fs.rmSync(dir,{recursive:true,force:true,maxRetries:8});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
