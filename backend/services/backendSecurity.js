const proxyaddr = require('proxy-addr');
const ipaddr = require('ipaddr.js');
const { isIP } = require('node:net');
const logTimes = new Map();
function operationalLog(event, group = 'backend') {
  // No IPs, codes, filenames, passwords, body data or user-controlled strings.
  const key = `${event}:${group}`, now = Date.now();
  if (now - (logTimes.get(key) || 0) < 1000) return;
  if (logTimes.size >= 100) logTimes.clear();
  logTimes.set(key, now); console.warn(JSON.stringify({ type: 'backend_guard', event, group }));
}
function integer(name, fallback, min = 1) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(value) || value < min) throw new Error(`Invalid ${name}`);
  return value;
}
function ipKey(value) {
  try {
    const ip = ipaddr.process(String(value).split('%')[0]);
    if (ip.kind() === 'ipv4') return ip.toString();
    return ip.toByteArray().slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('') + '/64';
  } catch { return 'unknown'; }
}
function createRateLimiter(windowMs, max, blockMs = windowMs, { maxEntries = integer('RATE_LIMIT_MAX_ENTRIES', 10000), now = Date.now } = {}) {
  const entries = new Map();
  const sweep = () => { const time = now(); for (const [key, r] of entries) if (time >= r.expires) entries.delete(key); };
  const timer = setInterval(sweep, Math.min(windowMs, 60000)); timer.unref();
  const check = (value, consume = true) => {
    const time = now(), key = ipKey(value); let r = entries.get(key);
    if (r && time >= r.expires) { entries.delete(key); r = null; }
    if (!r) {
      if (entries.size >= maxEntries) { sweep(); if (entries.size >= maxEntries) return { allowed: false, retryAfter: Math.max(1, Math.ceil(windowMs / 1000)) }; }
      r = { count: 0, reset: time + windowMs, blocked: 0, expires: time + windowMs }; entries.set(key, r);
    }
    if (time < r.blocked) return { allowed: false, retryAfter: Math.max(1, Math.ceil((r.blocked - time) / 1000)) };
    if (time >= r.reset) { r.count = 0; r.reset = time + windowMs; }
    if (r.count >= max) { r.blocked = time + blockMs; r.expires = Math.max(r.reset, r.blocked); return { allowed: false, retryAfter: Math.max(1, Math.ceil(blockMs / 1000)) }; }
    if (consume) r.count++; r.expires = r.reset; return { allowed: true, retryAfter: 0 };
  };
  check.close = () => clearInterval(timer); check.size = () => entries.size; check.sweep = sweep;
  return check;
}
function configureProxy(app, cidrs = process.env.TRUSTED_PROXY_CIDRS || '') {
  const trusted = cidrs.trim() ? proxyaddr.compile(cidrs.split(',').map(s => s.trim())) : () => false;
  app.set('trust proxy', trusted);
  app.locals.clientAddress = req => {
    const peer = req.socket.remoteAddress, value = req.headers['x-forwarded-for'];
    return trusted(peer) && typeof value === 'string' && isIP(value) ? value : peer;
  };
  app.use((req, res, next) => {
    // Nginx must OVERWRITE X-Forwarded-For with one validated client address.
    const forwarded = req.headers['x-forwarded-for'];
    if (trusted(req.socket.remoteAddress) && forwarded && (!isIP(forwarded) || forwarded.includes(','))) return res.status(400).json({ error: 'Invalid proxy forwarding configuration', code: 'INVALID_FORWARDED_ADDRESS' });
    next();
  });
}
function rateMiddleware(check, group) {
  return (req, res, next) => {
    const result = check(req.ip || req.socket.remoteAddress);
    if (result.allowed) return next();
    operationalLog('rate_rejected', group);
    res.set('Retry-After', String(result.retryAfter));
    return res.status(429).json({ error: 'Too many requests. Please wait before trying again.', code: 'RATE_LIMITED', retryAfter: result.retryAfter });
  };
}
function createBackendRateGuard() {
  const defaults = { SHARE: 30, SHARE_CONTROL: 600, CONVERSION: 20, COMPRESSION: 20, BACKGROUND: 6, LOOKUP: 30, DOWNLOAD: 300, CHUNK: 1200, DIAGNOSTIC: 5 };
  const guards = Object.fromEntries(Object.entries(defaults).map(([name, max]) => [name, rateMiddleware(createRateLimiter(integer('RATE_WINDOW_MS', 60000), integer(`RATE_${name}_MAX`, max)), name)]));
  const windowMs = integer('RATE_WINDOW_MS', 60000);
  const failedCodes = createRateLimiter(integer('RATE_CODE_WINDOW_MS', 60000), integer('RATE_CODE_FAILURE_MAX', 10), integer('RATE_CODE_BLOCK_MS', 900000));
  const sockets = createRateLimiter(windowMs, integer('RATE_P2P_CONNECT_MAX', 60));
  const attempts = createRateLimiter(windowMs, integer('RATE_LOOKUP_MAX', 30));
  const middleware = (req, res, next) => {
    const route = req.path.replace(/\/+$/, '').toLowerCase() || '/';
    let group;
    if (req.method === 'POST') {
      if (/^\/upload(?:-standard)?-chunk\//.test(route)) group = 'CHUNK';
      else if (/^\/(upload-session|upload-finalize)(?:\/|$)/.test(route)) group = 'SHARE_CONTROL';
      else if (route === '/pdf/unlock') group = 'UNLOCK';
      else if (/^\/(upload(?:-e2ee|-session|-finalize)?|resend|share-text(?:-e2ee)?|p2p\/session)(?:\/|$)/.test(route)) group = 'SHARE';
      else if (route === '/image-tools/remove-background') group = 'BACKGROUND';
      else if (/^\/compress\//.test(route)) group = 'COMPRESSION';
      else if (/^\/(convert(?:\/|-)|pdf\/|editor\/import\/)/.test(route)) group = 'CONVERSION';
    } else if (req.method === 'GET' || req.method === 'HEAD') {
      if (/^\/receive(?:-e2ee|-text-e2ee)?\//.test(route)) group = 'LOOKUP';
      else if (/^\/download(?:-all|-zip|-e2ee)?\//.test(route)) group = 'DOWNLOAD';
      else if (/diagnostic/.test(route) || route === '/health/compression') group = 'DIAGNOSTIC';
    }
    if (group === 'LOOKUP' || group === 'DOWNLOAD') {
      const ip = req.ip || req.socket.remoteAddress;
      const failure = failedCodes(ip, false);
      if (!failure.allowed) return rateMiddleware(() => failure, 'CODE_ATTEMPT')(req, res, next);
      res.once('finish', () => { if ([400, 404, 410].includes(res.statusCode)) failedCodes(ip); });
    }
    if (group === 'UNLOCK') return require('./passwordAttempts').passwordAttemptGuard(req, res, next);
    return group ? guards[group](req, res, next) : next();
  };
  middleware.socketAttempt = ip => sockets(ip);
  middleware.codeAttempt = ip => {
    const failed = failedCodes(ip, false); return failed.allowed ? attempts(ip) : failed;
  };
  middleware.codeFailure = ip => failedCodes(ip);
  return middleware;
}
module.exports = { integer, ipKey, createRateLimiter, configureProxy, rateMiddleware, createBackendRateGuard, operationalLog };
