export const MAX_BYTES = 1_000_000_000;
export const MULTIPART_BYTES = 80 * 1024 * 1024;
export type Action = 'share' | 'convert' | 'compress';
export type FileKind = 'pdf' | 'jpg' | 'png' | 'webp' | 'docx' | 'doc' | 'xlsx' | 'xls' | 'pptx' | 'ppt' | 'csv' | 'txt' | 'html' | 'rtf' | 'svg' | 'zip';
const kinds = new Set<FileKind>(['pdf','jpg','png','webp','docx','doc','xlsx','xls','pptx','ppt','csv','txt','html','rtf','svg','zip']);
const mimeKinds: Record<string, FileKind> = {
  'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/svg+xml':'svg',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'xlsx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation':'pptx',
  'text/plain':'txt','text/csv':'csv','text/html':'html','application/zip':'zip',
};
export function detectFile(name: string, mime = ''): FileKind | undefined {
  const basename=name.split(/[?#]/)[0]?.split('/').pop() || '';
  const ext = basename.includes('.') ? basename.split('.').pop()?.toLowerCase() : undefined;
  if (ext === 'jpeg') return 'jpg';
  if (ext && kinds.has(ext as FileKind)) return ext as FileKind;
  return mimeKinds[mime.split(';')[0]?.trim().toLowerCase() ?? ''];
}
export type Capability = { id: string; label: string; inputs: FileKind[]; output: string; endpoint: string; defaults?: Record<string,string> };
const cap = (id: string, inputs: FileKind[], output: string, endpoint = id): Capability =>
  ({id, label: id.split('-to-').map(s=>s.toUpperCase()).join(' to '), inputs, output, endpoint:'/convert/'+endpoint});
export const CONVERSIONS: Capability[] = [
  cap('pdf-to-word',['pdf'],'docx'), cap('pdf-to-excel',['pdf'],'xlsx'),
  cap('pdf-to-powerpoint',['pdf'],'pptx'), cap('pdf-to-pdfa',['pdf'],'pdf'),
  cap('pdf-to-jpg',['pdf'],'zip'), cap('pdf-to-png',['pdf'],'zip'),
  cap('pdf-to-text',['pdf'],'txt'), cap('pdf-to-html',['pdf'],'html'),
  cap('word-to-pdf',['docx','doc'],'pdf'), cap('excel-to-pdf',['xlsx','xls'],'pdf'),
  cap('powerpoint-to-pdf',['pptx','ppt'],'pdf'), cap('word-to-text',['docx','doc'],'txt'),
  cap('word-to-html',['docx','doc'],'html'), cap('excel-to-csv',['xlsx','xls'],'csv'),
  cap('csv-to-excel',['csv'],'xlsx'), cap('text-to-pdf',['txt'],'pdf'),
  cap('html-to-pdf',['html'],'pdf'), cap('rtf-to-word',['rtf'],'docx'),
  cap('jpg-to-pdf',['jpg'],'pdf'), cap('png-to-pdf',['png'],'pdf'),
  cap('jpg-to-png',['jpg'],'png'), cap('png-to-jpg',['png'],'jpg'),
  cap('webp-to-jpg',['webp'],'jpg'), cap('jpg-to-webp',['jpg'],'webp'),
  cap('png-to-webp',['png'],'webp'), cap('svg-to-png',['svg'],'png'),
];
export function conversionsFor(kind?: FileKind) { return CONVERSIONS.filter(c=>kind && c.inputs.includes(kind)); }
export function validateSize(size: number, limit = MAX_BYTES) {
  if (!Number.isSafeInteger(size) || size < 0 || size > limit) throw new Error(limit===MAX_BYTES?'File exceeds the maximum supported size of 1 GB.':'File exceeds the tool limit of '+formatSize(limit)+'.');
}
export function conversionLimit(kind?:FileKind) {
  if(kind==='pdf'||(kind&&['doc','docx','xls','xlsx','ppt','pptx'].includes(kind))) return 50*1024*1024;
  if(kind&&['jpg','png','webp','svg'].includes(kind)) return 25*1024*1024;
  return 100*1024*1024;
}
export function validCode(code: string) { return /^[a-z0-9]{4}$/i.test(code.trim()); }
export function safeFilename(name: string) {
  const clean = name.replace(/[\\/\x00-\x1f\x7f:*?"<>|]/g, '_').replace(/^\.+/, '').trim().slice(0,180);
  return clean || 'zipdrop-file';
}
export function actionAllowed(action: Action, kind?: FileKind) {
  return action === 'share' ? Boolean(kind) : action === 'convert' ? conversionsFor(kind).length > 0 : Boolean(kind && ['pdf','jpg','png','webp','zip'].includes(kind));
}
export function formatSize(n: number) { return n < 1024 ? n+' B' : n < 1048576 ? (n/1024).toFixed(1)+' KB' : (n/1048576).toFixed(1)+' MB'; }
export type Operation = { id: string; state: 'running'|'complete'|'error'|'cancelled'; action: Action; message?: string; code?: string; link?:string; expiresAt?: string; outputName?: string; outputSize?: number; originalSize?: number; progress?: number };
export function isTerminal(state: Operation['state']) { return state !== 'running'; }

