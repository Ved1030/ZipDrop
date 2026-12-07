export function downloadBlob(blob:Blob,name:string){
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");
  link.href=url;link.download=name;link.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function formatBytes(bytes:number){
  if(bytes>=1_000_000)return `${(bytes/1_000_000).toLocaleString(undefined,{maximumFractionDigits:2})} MB`;
  if(bytes>=1000)return `${(bytes/1000).toLocaleString(undefined,{maximumFractionDigits:1})} KB`;
  return `${bytes.toLocaleString()} bytes`;
}
