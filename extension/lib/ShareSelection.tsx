import { AlertCircle, X } from 'lucide-react';
import { formatSize, MAX_BYTES } from './core';
import { ResultFileInfo } from './ResultCard';
import { totalFileSize, type ShareSizeError } from './shareFilesPolicy';

export function ShareSelection({files,error,disabled,onRemove,onClear}:{files:File[];error?:ShareSizeError;disabled:boolean;onRemove:(index:number)=>void;onClear:()=>void}){
  const total=totalFileSize(files);
  return <>
    {error&&<div className="receive-alert" role="alert"><AlertCircle size={18} aria-hidden="true"/><div><strong>File size limit exceeded</strong><p>The combined size of your selected files exceeds 1 GB.</p><p>Attempted total: {formatSize(error.attemptedSize)}</p></div></div>}
    {files.length>0&&<div className="share-selection">
      <div className="share-selection-heading"><strong>{files.length} {files.length===1?'file':'files'} selected</strong>{files.length>1&&<button type="button" disabled={disabled} onClick={onClear}>Clear All</button>}</div>
      <div className="share-file-list">{files.map((file,index)=><article className="share-file-row" key={index}>
        <ResultFileInfo name={file.name} size={file.size} type={file.type}/>
        <button type="button" className="icon" disabled={disabled} onClick={()=>onRemove(index)} aria-label={'Remove '+file.name}><X size={16}/></button>
      </article>)}</div>
      <div className="share-usage"><p>{formatSize(total)} of 1 GB selected</p><progress max={MAX_BYTES} value={total} aria-label="Combined file size"/></div>
    </div>}
  </>;
}
