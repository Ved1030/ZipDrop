import type { ReactNode } from 'react';

export function UploadDropZone({className,onBrowse,disabled,children}:{
  className:string;onBrowse:()=>void;disabled:boolean;children:ReactNode;
}){
  return <div className={className+' clickable-drop'}>
    <button type="button" className="drop-zone-browse" disabled={disabled}
      aria-label="Drag & drop files here or click to browse" onClick={onBrowse}/>
    {children}
  </div>;
}
