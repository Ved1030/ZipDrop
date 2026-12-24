import { detectFile, type FileKind } from './core';
import { inspectContext } from './contextFiles';

export type HoverTarget={element:HTMLElement;kind:FileKind;url?:string;name?:string;size?:number};
const fileEnding=/\.(?:pdf|jpe?g|png|webp|docx?|xlsx?|pptx?|csv|txt|rtf|svg|zip)$/i;
const metadataSelector='[download_url],[data-download-url],[data-original-url],[data-filename],[data-file-name],[download],a[href],button,[role="button"],[data-attachment-id],[data-testid*="attachment" i],[title],[aria-label]';
const originalAttributes=['download_url','data-download-url','data-original-url'];

// Gmail exposes the downloadable attachment as MIME:filename:URL on some
// attachment cards. Never derive a download URL from a thumbnail's src.
export function parseDownloadMetadata(value:string|null){
  if(!value)return undefined;
  const match=/^([^:\s]+):(.+?):(https?:\/\/.+)$/i.exec(value);
  if(!match||!fileEnding.test(match[2]!))return undefined;
  try{
    const url=new URL(match[3]!);
    if(url.username||url.password)return undefined;
    return {name:match[2]!,mime:match[1]!,url:url.href};
  }catch{return undefined;}
}

function namesOn(element:Element):string[]{
  if(element instanceof HTMLImageElement)return [];
  const metadata=parseDownloadMetadata(element.getAttribute('download_url'));
  const values=[metadata?.name,element.getAttribute('data-filename'),element.getAttribute('data-file-name'),
    element.getAttribute('download'),element.getAttribute('title'),element.getAttribute('aria-label'),
    element.childElementCount===0?element.textContent:undefined];
  const names:string[]=[];
  for(const value of values){
    if(!value||value.length>220)continue;
    const name=value.trim().replace(/^(?:download|attachment|file):?\s+/i,'');
    if(fileEnding.test(name)&&!/[\/\\\r\n<>]/.test(name)&&detectFile(name))names.push(name);
  }
  return names;
}

function attachmentSize(card:HTMLElement){
  for(const element of [card,...card.querySelectorAll('[data-file-size],[data-attachment-size]')]){
    const raw=element.getAttribute('data-file-size')||element.getAttribute('data-attachment-size');
    if(raw&&/^\d+$/.test(raw)){const size=Number(raw);if(Number.isSafeInteger(size)&&size>0)return size;}
  }
}
function originalLink(card:HTMLElement,name:string,kind:FileKind):string|undefined{
  const elements=[card,...card.querySelectorAll<HTMLElement>(metadataSelector)];
  for(const element of elements){
    for(const attr of originalAttributes){
      const value=element.getAttribute(attr);
      const metadata=parseDownloadMetadata(value);
      if(metadata){
        if(metadata.name===name&&(!detectFile('',metadata.mime)||detectFile('',metadata.mime)===kind))return metadata.url;
        continue;
      }
      if(!value||attr==='download_url')continue;
      try{
        const url=new URL(value,location.href);
        if(['http:','https:'].includes(url.protocol)&&!url.username&&!url.password)return url.href;
      }catch{/* Not a download URL. */}
    }
  }
  const candidates=elements.filter((element):element is HTMLAnchorElement=>element instanceof HTMLAnchorElement)
    .filter(a=>{
      const info=inspectContext(a.href);
      return a.hasAttribute('download')||/[?&](?:attid|realattid)=|[?&]view=att(?:&|$)|\/download(?:\/|\?|$)/i.test(a.href)||
        (info.kind===kind&&(!info.name||info.name===name)&&(!a.querySelector('img')||namesOn(a).includes(name)));
    });
  const exact=candidates.filter(a=>a.download===name||inspectContext(a.href).name===name||namesOn(a).includes(name));
  const urls=[...new Set((exact.length?exact:candidates).map(a=>a.href))];
  return urls.length===1?urls[0]:undefined;
}

export function findHoverTarget(node:Element):HoverTarget|undefined{
  const image=node.closest('img');
  // Search the enclosing card, including sibling filename and download
  // metadata. Stop at ambiguous containers rather than picking another file.
  let scope:Element|null=node instanceof HTMLImageElement?node.parentElement:node;
  let unresolved:HoverTarget|undefined;
  for(let depth=0;scope instanceof HTMLElement&&scope!==document.body&&depth<9;depth++,scope=scope.parentElement){
    const candidates=[...namesOn(scope)];
    const leaves=scope.querySelectorAll('span,div,button,a,img,[download_url],[data-filename],[data-file-name],[title],[aria-label]');
    if(leaves.length>120)break;
    for(const el of leaves)candidates.push(...namesOn(el));
    const names=[...new Set(candidates)];
    if(names.length>1)return unresolved;
    if(names.length===1){
      const name=names[0]!,kind=detectFile(name)!;
      const url=originalLink(scope,name,kind);
      // A named file without a download URL must not fall back to an image.
      if(url)return {element:scope,kind,name,url,size:attachmentSize(scope)};
      unresolved={element:scope,kind,name,size:attachmentSize(scope)};
    }
  }
  if(unresolved)return unresolved;
  const anchor=node.closest<HTMLAnchorElement>('a[href]');
  if(anchor){
    const info=inspectContext(anchor.href);
    if(info.kind)return {element:anchor,kind:info.kind,name:info.name,url:anchor.href};
  }
  if(image instanceof HTMLImageElement){
    const name=[image.getAttribute('alt'),image.getAttribute('title')].find(value=>value&&fileEnding.test(value.trim())&&!/[\/\\\r\n<>]/.test(value))?.trim();
    const kind=detectFile(name||'');
    if(name&&kind)return {element:image,kind,name};
  }
  // Ordinary standalone web images remain supported. Attachment sites and
  // explicit attachment containers require an original download source.
  if(image instanceof HTMLImageElement){
    if(/(^|\.)(mail\.google\.com|chatgpt\.com|chat\.openai\.com|drive\.google\.com)$/i.test(location.hostname)||
      image.closest('[data-attachment-id],[data-testid*="attachment" i]'))return undefined;
    const rect=image.getBoundingClientRect(),raw=image.currentSrc||image.src;
    if(rect.width<32||rect.height<32||!/^(https?:|blob:|data:image\/)/i.test(raw))return undefined;
    const info=inspectContext(raw,'image');
    const dataKind=/^data:image\/(png|jpeg|webp|svg\+xml)/i.exec(raw)?.[1]?.toLowerCase();
    const kind=info.kind||(dataKind==='png'?'png':dataKind==='webp'?'webp':dataKind==='svg+xml'?'svg':dataKind==='jpeg'?'jpg':
      raw.startsWith('blob:')?'jpg':undefined);
    if(kind&&['jpg','png','webp','svg'].includes(kind))return {element:image,kind,url:raw};
  }
  return undefined;
}
