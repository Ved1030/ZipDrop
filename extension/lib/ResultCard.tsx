import { File, FileArchive, FileImage, FileSpreadsheet, FileText, Presentation, type LucideIcon } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { detectFile, formatSize } from './core';

export function ResultCard({title,children}:{title:string;children:ReactNode}) {
  return <section className="result-card"><h2>{title}</h2>{children}</section>;
}

export function ResultFileInfo({name,size,type='',icon}:{name:string;size:number;type?:string;icon?:LucideIcon}) {
  const kind=detectFile(name,type);
  const Icon=icon||(kind==='zip'?FileArchive:kind&&['jpg','png','webp','svg'].includes(kind)?FileImage:
    kind&&['xlsx','xls','csv'].includes(kind)?FileSpreadsheet:kind&&['ppt','pptx'].includes(kind)?Presentation:
    kind?FileText:File);
  const format=kind?.toUpperCase()||name.split('.').slice(1).pop()?.toUpperCase()||'File';
  return <div className="result-file-info"><span className="result-file-icon" aria-hidden="true"><Icon size={20}/></span>
    <div className="result-file-details"><strong title={name}>{name}</strong><p>{format} · {formatSize(size)}</p></div></div>;
}

export function ActionGrid({children}:{children:ReactNode}) {
  return <div className="result-action-grid">{children}</div>;
}

export function ResultAction({icon:Icon,primary=false,wide=false,...props}:ButtonHTMLAttributes<HTMLButtonElement>&{icon:LucideIcon;primary?:boolean;wide?:boolean}) {
  return <button {...props} className={'result-action'+(primary?' result-action-primary':'')+(wide?' result-action-wide':'')}><Icon size={16} aria-hidden="true"/>{props.children}</button>;
}
