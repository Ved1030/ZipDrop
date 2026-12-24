// In-process admission for streaming and preparation. Keys are used only in memory.
class DownloadAdmission {
  constructor({maxActive, maxWaiting = 100, waitMs = 15000, perClient = Math.max(1, maxActive - 1), onEvent = () => {}}) {
    if (![maxActive, waitMs, perClient].every(n => Number.isSafeInteger(n) && n > 0) || !Number.isSafeInteger(maxWaiting) || maxWaiting < 0) throw new Error('Invalid download limits');
    Object.assign(this, {maxActive, maxWaiting, waitMs, perClient, onEvent});
    this.active = 0; this.waiting = []; this.clients = new Map(); this.lastClient = undefined;
    this.metrics = {successful:0, failed:0, cancelled:0, timedOut:0, bytes:0, waitMs:0, durationMs:0, rejected:0, cleanupFailures:0, releases:{}};
  }
  event(name, value = 1) { this.onEvent(name, value); }
  snapshot() { return {active:this.active, queued:this.waiting.length, available:this.maxActive-this.active, maxActive:this.maxActive, maxWaiting:this.maxWaiting, ...this.metrics, releases:{...this.metrics.releases}}; }
  acquire(client, signal) {
    if (signal?.aborted) return Promise.reject(signal.reason);
    return new Promise((resolve, reject) => {
      const entry = {client, signal, resolve, reject, since:Date.now()};
      if (!this.waiting.length && this.canStart(client)) return this.start(entry);
      if (this.waiting.length >= this.maxWaiting || this.waiting.filter(e => e.client === client).length >= Math.max(1, Math.ceil(this.maxWaiting / 2))) {
        this.metrics.rejected++; this.event('queue_full'); return reject(capacityError());
      }
      entry.cancel = () => { this.remove(entry); reject(signal.reason); this.drain(); };
      entry.timer = setTimeout(() => { this.remove(entry); this.metrics.rejected++; reject(capacityError()); this.drain(); }, this.waitMs);
      entry.timer.unref?.(); signal?.addEventListener('abort', entry.cancel, {once:true});
      this.waiting.push(entry); this.drain();
    });
  }
  canStart(client) { return this.active < this.maxActive && (this.clients.get(client) || 0) < this.perClient; }
  remove(entry) {
    const i = this.waiting.indexOf(entry); if (i >= 0) this.waiting.splice(i, 1);
    clearTimeout(entry.timer); entry.signal?.removeEventListener('abort', entry.cancel);
  }
  start(entry) {
    this.remove(entry); this.active++; this.lastClient = entry.client;
    this.clients.set(entry.client, (this.clients.get(entry.client) || 0) + 1);
    const waited = Date.now() - entry.since; this.metrics.waitMs += waited;
    const started = Date.now(); let released = false;
    entry.resolve({release:(reason = 'failed', bytes = 0) => {
      if (released) return false;
      released = true; this.active--;
      const count = this.clients.get(entry.client) - 1;
      if (count) this.clients.set(entry.client, count); else this.clients.delete(entry.client);
      const key = ['successful','failed','cancelled','timedOut'].includes(reason) ? reason : 'failed';
      this.metrics[key]++; this.metrics.bytes += bytes; this.metrics.durationMs += Date.now() - started;
      this.metrics.releases[key] = (this.metrics.releases[key] || 0) + 1;
      this.event('released_' + key); this.drain(); return true;
    }});
  }
  drain() {
    while (this.active < this.maxActive) {
      let index = this.waiting.findIndex(e => e.client !== this.lastClient && this.canStart(e.client));
      if (index < 0) index = this.waiting.findIndex(e => this.canStart(e.client));
      if (index < 0) break;
      this.start(this.waiting[index]);
    }
  }
  cleanupFailed() { this.metrics.cleanupFailures++; this.event('cleanup_failed'); }
}
function capacityError() { return Object.assign(new Error('Download capacity is temporarily full. Try again shortly.'), {status:503, code:'DOWNLOAD_CONCURRENCY_LIMIT', retryAfter:15, publicDownloadError:true}); }
module.exports = {DownloadAdmission, capacityError};
