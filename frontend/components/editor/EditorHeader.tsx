"use client";
import {useState} from 'react';
import {Check,AlertCircle,LoaderCircle,FolderOpen,Download,Share2,PanelLeft,Info} from 'lucide-react';
import {WordDownloadMenu,type MenuAnchor} from './WordMenu';
interface EditorHeaderProps {
  fileName: string;
  isSaving: boolean;
  saveError?:string;
  onSaveStatusClick?:()=>void;
  onBack: () => void;
  onDownload: (format?: string) => void;
  onOpenFile: () => void;
  onShareEdited: () => void;
  onTogglePages: () => void;
  onToggleInfo: () => void;
}


export default function EditorHeader({isSaving,saveError,onSaveStatusClick,onDownload,onOpenFile,onShareEdited,onTogglePages,onToggleInfo}:EditorHeaderProps){
 const [anchor,setAnchor]=useState<MenuAnchor|null>(null);
 return <div className="zd-word-actions"><button className="zd-save-status" onClick={onSaveStatusClick} title={saveError||'Changes saved locally in this browser'} aria-live="polite" style={{color:saveError?'#b42318':undefined}}>{saveError?<AlertCircle size={13}/>:isSaving?<LoaderCircle size={13}/>:<Check size={13}/>}<span>{saveError?'Save Failed':isSaving?'Saving…':'Saved'}</span></button><button className="zd-action-panel" aria-label="Show pages" title="Pages" onClick={onTogglePages}><PanelLeft size={16}/></button><button className="zd-action-panel" aria-label="Show document information" title="Document information" onClick={onToggleInfo}><Info size={16}/></button><button aria-label="Open file" title="Open file" onClick={onOpenFile}><FolderOpen size={16}/><span>Open File</span></button><button className="primary" aria-label="Download" title="Download" onClick={e=>setAnchor(anchor?null:e.currentTarget.getBoundingClientRect())}><Download size={16}/><span>Download</span></button><button aria-label="Share edited copy" title="Share edited copy" onClick={onShareEdited}><Share2 size={16}/><span>Share Edited</span></button>{anchor&&<WordDownloadMenu anchor={anchor} onChoose={onDownload} onClose={()=>setAnchor(null)}/>}</div>;
}
