const { jobs, drainChildren } = require('./jobContext');
const { integer, operationalLog } = require('../services/backendSecurity');
const failure = (message, code, status = 503) => Object.assign(new Error(message), { code, status, retryAfter: 15 });

class ConcurrencyLimiter {
  constructor(options = {}) {
    this.maxConcurrent = options.maxConcurrent ?? 1;
    this.maxQueue = options.maxQueue ?? integer('PROCESSING_QUEUE_CAPACITY', 2, 0);
    this.queueTimeout = options.queueTimeout ?? integer('PROCESSING_QUEUE_WAIT_MS', 30000);
    this.timeout = options.timeout ?? integer('PROCESSING_TIMEOUT_MS', 600000);
    this.name = options.name || 'processing'; this.running = 0; this.queue = [];
    if (![this.maxConcurrent, this.queueTimeout, this.timeout].every(n => Number.isSafeInteger(n) && n > 0) || !Number.isSafeInteger(this.maxQueue) || this.maxQueue < 0) throw new Error('Invalid processing limits');
  }
  run(fn, signal = jobs.getStore()?.signal) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(signal.reason || failure('Operation aborted', 'JOB_ABORTED', 408));
      if (this.running >= this.maxConcurrent && this.queue.length >= this.maxQueue) {
        operationalLog('queue_full', this.name); return reject(failure('Processing capacity is full. Try again shortly.', 'QUEUE_FULL'));
      }
      const task = { fn, resolve, reject, signal, controller: new AbortController(), started: false, slotReleased: false };
      task.abort = () => {
        task.controller.abort(signal?.reason || failure('Operation aborted', 'JOB_ABORTED', 408));
        if (!task.started) { this._remove(task); reject(task.controller.signal.reason); }
      };
      signal?.addEventListener('abort', task.abort, { once: true });
      if (this.running < this.maxConcurrent) void this._start(task);
      else {
        this.queue.push(task);
        task.waitTimer = setTimeout(() => {
          this._remove(task); operationalLog('queue_timeout', this.name);
          reject(failure('Processing queue wait timed out. Try again shortly.', 'QUEUE_TIMEOUT'));
        }, this.queueTimeout);
      }
    });
  }
  _remove(task) {
    const index = this.queue.indexOf(task); if (index >= 0) this.queue.splice(index, 1);
    clearTimeout(task.waitTimer); task.signal?.removeEventListener('abort', task.abort);
  }
  _releaseSlot(task) {
    if (task.started && !task.slotReleased) { task.slotReleased = true; this.running--; this.processQueue(); }
  }
  processQueue() {
    while (this.running < this.maxConcurrent && this.queue.length) void this._start(this.queue.shift());
  }
  async _start(task) {
    clearTimeout(task.waitTimer); this.running++; task.started = true;
    const context = { signal: task.controller.signal, children: new Set() };
    const timer = setTimeout(() => {
      operationalLog('processing_timeout', this.name);
      task.controller.abort(failure('Processing timed out', 'PROCESSING_TIMEOUT', 504));
    }, this.timeout);
    let result, error;
    try { result = await jobs.run(context, () => task.fn(context.signal)); }
    catch (err) { error = err; }
    finally {
      await drainChildren(context); clearTimeout(timer);
      task.signal?.removeEventListener('abort', task.abort);
      error = task.controller.signal.aborted ? task.controller.signal.reason : error;
      this._releaseSlot(task);
    }
    if (error) task.reject(error); else task.resolve(result);
  }
  getStatus() { return { name: this.name, maxConcurrent: this.maxConcurrent, running: this.running, queued: this.queue.length, maxQueue: this.maxQueue, queueTimeout: this.queueTimeout, timeout: this.timeout }; }
  clear() {
    for (const task of [...this.queue]) { this._remove(task); task.reject(failure('Processing queue cleared', 'QUEUE_CLEARED')); }
  }
}
const settings = { backgroundRemoval: [1, 300000], pdfToDocx: [2, 300000], libreoffice: [1, 300000], pdfCompression: [2, 300000], imageCompression: [3, 180000], pdfToImage: [2, 300000], processing: [2, 600000] };
const limiters = Object.fromEntries(Object.entries(settings).map(([name, [count, timeout]]) => {
  const prefix = name.replace(/[A-Z]/g, c => '_' + c).toUpperCase();
  return [name, new ConcurrencyLimiter({ name, maxConcurrent: integer(`${prefix}_CONCURRENCY`, count), timeout: integer(`${prefix}_TIMEOUT_MS`, timeout) })];
}));
module.exports = { ConcurrencyLimiter, limiters, getLimiter: name => limiters[name], getAllLimiterStatus: () => Object.fromEntries(Object.entries(limiters).map(([name, limiter]) => [name, limiter.getStatus()])) };
