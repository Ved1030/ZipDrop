/* eslint-disable @typescript-eslint/no-require-imports */
// Isolated real backend, MongoDB and Next.js. Never use production configuration.
const {spawn,execFileSync}=require('node:child_process');
const path=require('node:path');
const os=require('node:os');
const fs=require('node:fs');
const crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..');
const frontend=path.join(root,'frontend');
const {MongoMemoryServer}=require(path.join(root,'backend/node_modules/mongodb-memory-server'));
const children=[];
const baseEnv=Object.fromEntries(['PATH','Path','SystemRoot','SYSTEMROOT','WINDIR','HOME','USERPROFILE','TEMP','TMP','LOCALAPPDATA','APPDATA'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
function start(args,cwd,env){
  const child=spawn(process.execPath,args,{cwd,env:{...baseEnv,...env},stdio:'inherit'});
  children.push(child);return child;
}
async function ready(url,child){
  for(let i=0;i<120;i++){
    if(child.exitCode!==null)throw Error('Local service exited before readiness: '+url);
    try{const r=await fetch(url);if(r.ok)return;}catch{}
    await new Promise(resolve=>setTimeout(resolve,1000));
  }
  throw Error('Local service did not start: '+url);
}
async function main(){
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'zipdrop-live-test-'));
  let mongo;
  try{
    mongo=await MongoMemoryServer.create({instance:{ip:'127.0.0.1'},binary:{systemBinary:process.env.MONGOMS_SYSTEM_BINARY||path.join(os.homedir(),'.cache','mongodb-binaries','mongod-x64-win32-8.2.6.exe')}});
    const backend=start(['--require',path.join(__dirname,'collaboration-loopback.cjs'),'server.js'],path.join(root,'backend'),{
      NODE_ENV:'test',DOTENV_CONFIG_PATH:path.join(temp,'no-env'),PORT:'5517',MONGO_URI:mongo.getUri(),
      STORAGE_ROOT:temp,MIN_FREE_DISK_BYTES:'0',STORAGE_QUOTA:'100000000000',
      ENCRYPTION_MASTER_KEY:crypto.randomBytes(32).toString('base64'),REQUIRE_DURABLE_STORE:'true',
      COLLABORATION_ENABLED:'true',COLLABORATION_ALLOWED_ORIGINS:'http://127.0.0.1:3510',
      FRONTEND_ORIGIN:'http://127.0.0.1:3510',CORS_ORIGIN:'http://127.0.0.1:3510',
      SHARE_EXPIRY_MS:'60000'
    });
    await ready('http://127.0.0.1:5517/',backend);
    const next=start(['node_modules/next/dist/bin/next','dev','-H','127.0.0.1','-p','3510'],frontend,{
      NODE_ENV:'development',NEXT_PUBLIC_COLLABORATION_ENABLED:'true',
      NEXT_PUBLIC_API_URL:'http://127.0.0.1:5517',NEXT_PUBLIC_ZIPDROP_CLOUDFLARE:'0',
      ZIPDROP_BUILD_DIR:'.next-collab-test',
      NEXT_FONT_GOOGLE_MOCKED_RESPONSES:path.join(frontend,'.collab-test-font.cjs'),
      NODE_OPTIONS:'--require '+path.join(frontend,'.collab-test-font-pre.cjs')
    });
    await ready('http://127.0.0.1:3510/editor?type=word',next);
    const test=start(['tests/collaboration-browser.cjs',...process.argv.slice(2)],frontend,{...baseEnv,CHROME_PATH:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    const exit=await new Promise(resolve=>test.on('exit',resolve));
    if(exit!==0)process.exitCode=1;
  }finally{
    for(const child of children.reverse())if(child.exitCode===null){
      if(process.platform==='win32'){try{execFileSync('taskkill',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore'});}catch{}}
      if(child.exitCode===null){const stopped=new Promise(resolve=>child.once('exit',resolve));child.kill('SIGTERM');await stopped;}
    }
    if(mongo)await mongo.stop();
    if(path.dirname(temp)===path.resolve(os.tmpdir())&&path.basename(temp).startsWith('zipdrop-live-test-'))
      fs.rmSync(temp,{recursive:true,force:true,maxRetries:8,retryDelay:250});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
