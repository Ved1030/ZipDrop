const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), http = require('node:http'), crypto = require('node:crypto');
const { once } = require('node:events');
const express = require('express');
const { WebSocket, WebSocketServer } = require('ws');
const { configureProxy, createBackendRateGuard, integer } = require('./backendSecurity');
const { randomShareCode, isShareCode } = require('./sharePolicy');

test('actual P2P handlers preserve registration, receiver queuing, signalling and heartbeat under bounded admission', async () => {
  const app = express(); configureProxy(app, ''); const guard = createBackendRateGuard(); app.use(guard);
  const timers = [], sockets = [];
  const code = fs.readFileSync(path.join(__dirname,'../server.js'),'utf8');
  const source = code.slice(code.indexOf('const forcedCodes ='),code.indexOf('function isDuplicateKeyError'));
  const environment={...process.env,P2P_MAX_SESSIONS:'2',P2P_MAX_CONNECTIONS:'10',P2P_MAX_WAITING_RECEIVERS:'1',P2P_MAX_RECEIVERS:'1',P2P_MESSAGE_MAX:'10'};
  const surface={locals:app.locals,post:(route,handler)=>app.post(route,(req,res,next)=>Promise.resolve(handler(req,res,next)))};
  const context = vm.createContext({ app:surface, backendRateGuard:guard, integer:(name,fallback)=>environment[name]===undefined?integer(name,fallback):Number(environment[name]), crypto, WebSocket, WebSocketServer, URL, Buffer, Date, console,
    process:{env:environment},
    isShareCode,randomShareCode,store:{async findOne(){return null;}},setInterval:(...args)=>{const t=setInterval(...args);timers.push(t);return t;},
  });
  vm.runInContext(source+'\nglobalThis.p2pFixture={configureP2pWebSocket,p2pWss,p2pSessions};',context);
  const server=http.createServer(app);context.p2pFixture.configureP2pWebSocket(server);await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
  const connect=async()=>{const ws=new WebSocket(`ws://127.0.0.1:${port}/api/ws/p2p`);sockets.push(ws);await once(ws,'open');return ws;};
  const waitMessage=(ws,types)=>new Promise(resolve=>{const receive=data=>{const msg=JSON.parse(data.toString());if(types.includes(msg.type)){ws.off('message',receive);resolve(msg);}};ws.on('message',receive);});
  const message=(ws,payload)=>{const response=waitMessage(ws,payload.type==='register'?['registered']:payload.type==='heartbeat'?['heartbeat-ack']:['joined','queued']);ws.send(JSON.stringify(payload));return response;};
  const create=()=>new Promise((resolve,reject)=>{const req=http.request({hostname:'127.0.0.1',port,path:'/p2p/session',method:'POST'},res=>{let body='';res.on('data',b=>body+=b);res.on('end',()=>resolve({status:res.statusCode,body:JSON.parse(body)}));});req.on('error',reject);req.end();});
  try {
    const first=await create();assert.equal(first.status,201);assert.match(first.body.code,/^[A-Z0-9]{4}$/);assert.equal((await create()).status,201);assert.equal((await create()).status,503);
    const sender=await connect();assert.equal((await message(sender,{type:'register',code:first.body.code})).type,'registered');
    const receiver=await connect();assert.equal((await message(receiver,{type:'join',code:first.body.code})).type,'joined');
    const incoming=waitMessage(sender,['signal']);receiver.send(JSON.stringify({type:'signal',signal:{type:'offer',sdp:'fixture'}}));assert.equal((await incoming).signal.sdp,'fixture');
    assert.equal((await message(sender,{type:'heartbeat'})).type,'heartbeat-ack');
    const waiting=await connect();assert.equal((await message(waiting,{type:'join',code:first.body.code})).type,'queued');
    const excess=await connect();const refused=once(excess,'close');excess.send(JSON.stringify({type:'join',code:first.body.code}));assert.equal((await refused)[0],1013);
    const admitted=waitMessage(waiting,['joined']);receiver.close();assert.equal((await admitted).type,'joined');
    const flood=await connect();const blocked=once(flood,'close');for(let i=0;i<11;i++)flood.send(JSON.stringify({type:'heartbeat'}));assert.equal((await blocked)[0],1008);
    const large=await connect();const tooLarge=once(large,'close');large.on('error',()=>{});large.send(Buffer.alloc(70*1024));assert.equal((await tooLarge)[0],1009);
  } finally {
    timers.forEach(clearInterval);for(const ws of sockets)ws.terminate();context.p2pFixture.p2pWss.close();server.closeAllConnections();await new Promise(r=>server.close(r));
  }
});
