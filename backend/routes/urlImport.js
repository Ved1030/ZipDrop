const express = require('express');
const dns = require('node:dns').promises;
const net = require('node:net');
const http = require('node:http');
const https = require('node:https');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const blocked = new net.BlockList();
for (const [address, prefix] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]]) blocked.addSubnet(address,prefix,'ipv4');
async function resolveTarget(raw) {
  const url = new URL(raw);
  if (!['http:','https:'].includes(url.protocol) || url.username || url.password || (url.port && !['80','443'].includes(url.port))) throw new Error('Unsupported URL');
  const host = url.hostname.replace(/^\[|\]$/g,'');
  if (net.isIP(host) === 6) throw new Error('IPv6 destinations are unsupported');
  const addresses = await dns.lookup(host,{all:true, family:4});
  if (!addresses.length || addresses.some(a => blocked.check(a.address,'ipv4'))) throw new Error('Destination is not public');
  return {url, address:addresses[0].address};
}
async function requestTarget(raw, signal, redirects = 0) {
  if (redirects > 4) throw new Error('Too many redirects');
  const {url,address} = await resolveTarget(raw);
  const response = await new Promise((resolve,reject) => {
    const req = (url.protocol === 'https:' ? https : http).get(url, {
      signal, agent:false, family:4,
      lookup:(_host, options, cb) => options.all ? cb(null,[{address,family:4}]) : cb(null,address,4),
      headers:{'Accept-Encoding':'identity'}
    },resolve);
    req.on('error',reject);
    req.setTimeout(15000,()=>req.destroy(new Error('Connection timed out')));
  });
  if ([301,302,303,307,308].includes(response.statusCode)) {
    response.destroy();
    if (!response.headers.location) throw new Error('Invalid redirect');
    return requestTarget(new URL(response.headers.location,url).href,signal,redirects+1);
  }
  if (response.statusCode !== 200) { response.destroy(); throw new Error('Download unavailable'); }
  return {response,url};
}
let active = 0;
const attempts = new Map();
const router = express.Router();
router.post('/', express.json({limit:'4kb'}), async (req,res) => {
  const now = Date.now();
  for (const [key,value] of attempts) if (now-value.start > 60000) attempts.delete(key);
  const key = req.ip;
  const record = attempts.get(key) || {start:now,count:0};
  if (++record.count > 10 || active >= 4 || attempts.size > 10000) return res.status(429).json({error:'Import limit reached. Try again later.'});
  attempts.set(key,record);
  if (typeof req.body?.url !== 'string' || req.body.url.length > 2048) return res.status(400).json({error:'Enter a valid download URL.'});
  active++;
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),120000);
  const abort = ()=>controller.abort();
  res.on('close',abort);
  try {
    const {response,url} = await requestTarget(req.body.url,controller.signal);
    const limit = 100 * 1024 * 1024;
    if (Number(response.headers['content-length']) > limit) { response.destroy(); throw new Error('URL imports are limited to 100 MiB'); }
    let name;
    try { name = decodeURIComponent(url.pathname.split('/').pop() || 'download'); } catch { name = 'download'; }
    name = name.replace(/[^a-zA-Z0-9._ -]/g,'_').replace(/^\.+/,'').slice(0,180) || 'download';
    res.set('Content-Type',response.headers['content-type'] || 'application/octet-stream');
    res.set('X-Import-Filename',name);
    res.set('Access-Control-Expose-Headers','X-Import-Filename');
    let bytes = 0;
    const limiter = new Transform({transform(chunk,_encoding,cb) { bytes += chunk.length; cb(bytes > limit ? new Error('Download too large') : null,chunk); }});
    await pipeline(response,limiter,res,{signal:controller.signal});
  } catch (error) {
    if (!res.headersSent && !res.destroyed) res.status(400).json({error: error.message === 'URL imports are limited to 100 MiB' ? error.message : 'Could not import this public download URL.'});
  } finally { clearTimeout(timer); res.off('close',abort); active--; }
});
module.exports = {router,resolveTarget};
