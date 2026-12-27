import {Send, Inbox, ArrowRightLeft, Minimize2, PanelRightOpen, Settings, Upload, Folder, type LucideIcon} from 'lucide-react';

export type WorkspaceView='share'|'receive'|'convert'|'compress';
const tabs:{id:WorkspaceView;label:string;icon:LucideIcon}[]=[
  {id:'share',label:'Share',icon:Send},
  {id:'receive',label:'Receive',icon:Inbox},
  {id:'convert',label:'Convert',icon:ArrowRightLeft},
  {id:'compress',label:'Compress',icon:Minimize2},
];

export function PopupHeader({onPanel,panelReady,onSettings,settingsOpen}:{onPanel?:()=>void;panelReady:boolean;onSettings:()=>void;settingsOpen:boolean}){
  return <header className="popup-header">
    <div className="popup-brand" aria-label="ZipDrop">
      <img className="popup-brand-icon" src="/icons/48.png" alt=""/>
      <img className="popup-wordmark" src="/wordmark.png" alt="ZipDrop"/>
    </div>
    <div className="popup-header-actions">
      {onPanel&&<button type="button" className="popup-icon-button" onClick={onPanel} disabled={!panelReady} aria-label="Open side panel" title="Open side panel"><PanelRightOpen size={18}/><span className="sr-only">Open side panel</span></button>}
      <button type="button" className="popup-icon-button" onClick={onSettings} aria-label="Settings" title="Settings" aria-expanded={settingsOpen}><Settings size={18}/></button>
    </div>
  </header>;
}

export function PopupNavigation({view,disabled,onSelect}:{view:WorkspaceView;disabled:boolean;onSelect:(view:WorkspaceView)=>void}){
  return <nav className="popup-navigation" aria-label="Workspace">
    {tabs.map(({id,label,icon:Icon})=><button key={id} type="button" data-view={id}
      className={view===id?'active':''} aria-current={view===id?'page':undefined}
      disabled={disabled} onClick={()=>onSelect(id)}><Icon size={18} aria-hidden="true"/><span>{label}</span></button>)}
  </nav>;
}

export function PopupUpload({view,disabled,onBrowse,onFolder}:{view:Exclude<WorkspaceView,'receive'>;disabled:boolean;onBrowse:()=>void;onFolder?:()=>void}){
  const copy={
    share:{title:'Share files',description:'Upload files to get a four-character code.'},
    convert:{title:'Convert a file',description:'Choose a file to see available formats.'},
    compress:{title:'Compress a file',description:'Choose a file to reduce its size.'},
  }[view];
  return <>
    <div className="popup-upload-heading"><h2>{copy.title}</h2><p>{copy.description}</p></div>
    <UploadDropZone className="drop popup-drop" onBrowse={onBrowse} disabled={disabled}>
      <span className="popup-upload-icon"><Upload size={21} aria-hidden="true"/></span>
      <p>Drag &amp; drop files here or click to browse</p>
      <button type="button" disabled={disabled} onClick={onBrowse}>Browse Files</button>
      {view==='share'&&onFolder&&<button type="button" disabled={disabled} onClick={onFolder}><Folder size={15}/> Choose Folder</button>}
      <small>Maximum 1 GB</small>
    </UploadDropZone>
  </>;
}
import { UploadDropZone } from './UploadDropZone';
