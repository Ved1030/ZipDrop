// Retry only a capacity response before any file bytes have been consumed.
export async function fetchDownload(url: string, options: RequestInit = {}): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, options);
    if (response.status !== 503 || attempt >= 2) return response;
    const body = await response.clone().json().catch(() => null) as { code?: string; retryAfter?: number } | null;
    if (body?.code !== 'DOWNLOAD_CONCURRENCY_LIMIT') return response;
    const seconds = Number(response.headers.get('Retry-After') || body.retryAfter || 0);
    const delay = Math.min(15000, Math.max(1000 * 2 ** attempt, Number.isFinite(seconds) ? seconds * 1000 : 0)) + Math.random() * 500;
    await new Promise<void>((resolve, reject) => {
      const signal = options.signal;
      if (signal?.aborted) { reject(signal.reason); return; }
      const abort = () => { clearTimeout(timer); reject(signal?.reason); };
      const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(); }, delay);
      signal?.addEventListener('abort', abort, { once: true });
    });
  }
}
