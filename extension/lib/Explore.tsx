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
  const shortcuts=['/pdf-editor','/word-editor','/image-tools/editor'];
  return <>
    <section className="popup-more">
      <h2>More from ZipDrop</h2>
      <div className="explore-links">
        {tools.filter(tool=>shortcuts.includes(tool.path))
          .map(({name,path,icon:Icon,category})=><a key={path} href={base+path} target="_blank" rel="noopener noreferrer" data-category={category}>
            <Icon size={16} aria-hidden="true"/><span>{path==='/word-editor'?'Word Editor':name}</span>
          </a>)}
      </div>
      <a className="visit-link" href={base+'/#tool-categories'} target="_blank" rel="noopener noreferrer">Explore All Tools <ExternalLink size={13}/></a>
      {!popup&&<details className="extra-explore"><summary>More tool categories</summary>
        <div className="explore-links">{tools.filter(tool=>!shortcuts.includes(tool.path)&&tool.path!=='/#tool-categories').map(({name,path,icon:Icon,category})=><a key={path} href={base+path} target="_blank" rel="noopener noreferrer" data-category={category}><Icon size={16}/><span>{name}</span></a>)}</div>
      </details>}
    </section>
    <footer className="extension-footer">
      <a href={POLICY_URLS.privacy} target="_blank" rel="noopener noreferrer">Privacy Policy</a>
      <a href={POLICY_URLS.terms} target="_blank" rel="noopener noreferrer">Terms of Use</a>
      <a href={base+'/'} target="_blank" rel="noopener noreferrer">ZipDrop.com</a>
    </footer>
  </>;
}
