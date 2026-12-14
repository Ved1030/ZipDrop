type QpdfModule = {
  configure(options: {wasmUrl: URL}): void;
  optimize(bytes: Uint8Array, options: Record<string, unknown>): Promise<unknown>;
  encrypt(bytes: Uint8Array, options: Record<string, unknown>): Promise<unknown>;
  decrypt(bytes: Uint8Array, password: string): Promise<unknown>;
  inspect(bytes: Uint8Array, password?: string): Promise<unknown>;
  check(bytes: Uint8Array, password?: string): Promise<unknown>;
};
export {};
let qpdfPromise: Promise<QpdfModule> | null = null;
function qpdf(): Promise<QpdfModule> {
  if(!qpdfPromise) {
    const load = new Function('path', 'return import(path)') as (path:string)=>Promise<QpdfModule>;
    qpdfPromise = load('/pdf-qpdf/index.js').then(module => { module.configure({wasmUrl: new URL('/pdf-qpdf/qpdf.wasm', self.location.origin)}); return module; });
  }
  return qpdfPromise;
}
const scope = self as unknown as {postMessage(message: unknown, transfer?: Transferable[]): void};

type QpdfRequest = {
  id: number;
  op: 'optimize'|'encrypt'|'decrypt'|'inspect'|'check';
  bytes: Uint8Array;
  userPassword?: string;
  ownerPassword?: string;
  permissions?: {print?: 'none'|'low'|'full'; modify?: 'none'|'assembly'|'form'|'annotate'|'all'; extract?: boolean; annotate?: boolean; form?: boolean; assemble?: boolean; modifyOther?: boolean};
  password?: string;
};

self.onmessage = async (event: MessageEvent<QpdfRequest>) => {
  const request = event.data;
  try {
    const qpdfApi = await qpdf();
    let result: unknown;
    if (request.op === 'optimize') result = await qpdfApi.optimize(request.bytes, {objectStreams:'generate',compressStreams:true,recompressFlate:true,removeUnreferenced:true,linearize:false});
    if (request.op === 'encrypt') result = await qpdfApi.encrypt(request.bytes, {userPassword:request.userPassword || '', ownerPassword:request.ownerPassword || '', permissions:request.permissions});
    if (request.op === 'decrypt') result = await qpdfApi.decrypt(request.bytes, request.password || '');
    if (request.op === 'inspect') result = await qpdfApi.inspect(request.bytes, request.password);
    if (request.op === 'check') result = await qpdfApi.check(request.bytes, request.password);
    const transfer: Transferable[] = [];
    if (result && typeof result === 'object' && 'bytes' in result && (result as {bytes?: Uint8Array}).bytes instanceof Uint8Array) transfer.push((result as {bytes: Uint8Array}).bytes.buffer);
    scope.postMessage({id:request.id, ok:true, result}, transfer);
  } catch (error) {
    scope.postMessage({id:request.id, ok:false, error:error instanceof Error ? error.message : String(error), code:(error as {code?: string})?.code});
  }
};
