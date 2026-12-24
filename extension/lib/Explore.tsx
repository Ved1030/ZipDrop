import { FilePenLine, FileText, Image, Images, Files, FolderOpen, Minimize2, ArrowRightLeft, LayoutGrid, ExternalLink, type LucideIcon } from 'lucide-react';
import { POLICY_URLS } from './policy';

const base='https://www.getzipdrop.com';
const tools:{name:string;path:string;icon:LucideIcon;category:string}[]=[
  {name:'PDF Editor',path:'/pdf-editor',icon:FilePenLine,category:'pdf'},
  {name:'Document Editor',path:'/word-editor',icon:FileText,category:'word'},
  {name:'Image Editor',path:'/image-tools/editor',icon:Image,category:'image'},
  {name:'Image Tools',path:'/image-tools',icon:Images,category:'image'},
  {name:'PDF Tools',path:'/pdf-tools',icon:Files,category:'pdf'},
  {name:'Document Tools',path:'/document-tools',icon:FolderOpen,category:'word'},
  {name:'Compression Tools',path:'/compression',icon:Minimize2,category:'slides'},
  {name:'Conversion Tools',path:'/conversion',icon:ArrowRightLeft,category:'sheet'},
  {name:'All Tools',path:'/#tool-categories',icon:LayoutGrid,category:'sheet'},
];
export function Explore({popup}:{popup:boolean}){
  if(popup)return <>
    <section className="popup-more">
      <h2>More from ZipDrop</h2>
      <div className="explore-links">
        {tools.filter(tool=>['/pdf-editor','/word-editor','/image-tools/editor','/#tool-categories'].includes(tool.path))
          .map(({name,path,icon:Icon,category})=><a key={path} href={base+path} target="_blank" rel="noopener noreferrer" data-category={category}>
            <Icon size={17} aria-hidden="true"/><span>{path==='/#tool-categories'?'Explore All Tools':name}</span><ExternalLink size={12} aria-hidden="true"/>
          </a>)}
      </div>
    </section>
    <footer className="extension-footer">
      <a href={POLICY_URLS.privacy} target="_blank" rel="noopener noreferrer">Privacy Policy</a>
      <a href={POLICY_URLS.terms} target="_blank" rel="noopener noreferrer">Terms of Use</a>
      <a href={base+'/'} target="_blank" rel="noopener noreferrer">ZipDrop.com</a>
    </footer>
  </>;
  return <>
    <section className="explore-tools">
      <details open={!popup||undefined}>
        <summary>Explore more with ZipDrop</summary>
        <p>Discover more powerful tools on the ZipDrop website.</p>
        <div className="explore-links">{tools.map(({name,path,icon:Icon,category})=><a key={path} href={base+path} target="_blank" rel="noopener noreferrer" data-category={category}>
          <Icon size={17} aria-hidden="true"/><span>{name}</span><ExternalLink size={13} aria-hidden="true"/>
        </a>)}</div>
        <a className="visit-link" href={base+'/#tool-categories'} target="_blank" rel="noopener noreferrer">Explore All Tools <ExternalLink size={14}/></a>
      </details>
    </section>
    <footer className="extension-footer">
      <a href={POLICY_URLS.privacy} target="_blank" rel="noopener noreferrer">Privacy Policy</a>
      <a href={POLICY_URLS.terms} target="_blank" rel="noopener noreferrer">Terms of Use</a>
      <a href={base+'/'} target="_blank" rel="noopener noreferrer">Visit ZipDrop</a>
    </footer>
  </>;
}
