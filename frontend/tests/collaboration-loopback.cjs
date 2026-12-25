/* eslint-disable @typescript-eslint/no-require-imports */
// Test-only preload. Bind the isolated backend to loopback.
const http=require('node:http');
const listen=http.Server.prototype.listen;
http.Server.prototype.listen=function(...args){
  if(String(args[0])==='5517')args.splice(1,0,'127.0.0.1');
  return listen.apply(this,args);
};
