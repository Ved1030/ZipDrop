/* pdf-lib's field subclasses expose the common methods through runtime-specific classes. */
/* eslint-disable @typescript-eslint/no-explicit-any */
import {PDFDocument,PDFName,PDFDict,PDFArray,PDFString,PDFNumber} from 'pdf-lib';

export type FormFieldInfo={name:string;type:'text'|'checkbox'|'radio'|'dropdown'|'list'|'unknown';value:string|string[];options?:string[];required:boolean;readOnly:boolean};
function fieldType(field: any): FormFieldInfo['type'] { const name=field.constructor?.name || ''; if(name.includes('TextField'))return 'text'; if(name.includes('CheckBox'))return 'checkbox'; if(name.includes('RadioGroup'))return 'radio'; if(name.includes('Dropdown'))return 'dropdown'; if(name.includes('OptionList'))return 'list'; return 'unknown'; }
function valueOf(field:any,type:FormFieldInfo['type']):string|string[]{try{if(type==='checkbox')return field.isChecked()?'Yes':'Off';if(type==='radio')return field.getSelected?.()||'';if(type==='dropdown'||type==='list')return field.getSelected?.()||field.getOptions?.()||[];return field.getText?.()||'';}catch{return '';}}

export async function listFormFields(bytes:Uint8Array):Promise<FormFieldInfo[]> {
  const doc=await PDFDocument.load(bytes,{updateMetadata:false,ignoreEncryption:true});
  const form=doc.getForm();
  return form.getFields().map((field:any)=>{const type=fieldType(field);return {name:field.getName(),type,value:valueOf(field,type),options:field.getOptions?.(),required:!!field.isRequired?.(),readOnly:!!field.isReadOnly?.()};});
}

export async function fillFormFields(bytes:Uint8Array, values:Record<string,string>, flatten=false):Promise<Uint8Array> {
  const doc=await PDFDocument.load(bytes,{updateMetadata:false,ignoreEncryption:true});
  const form=doc.getForm();
  for(const field of form.getFields() as any[]) {
    const name=field.getName(), value=values[name];
    if(value===undefined)continue;
    const type=fieldType(field);
    if(type==='text')field.setText(value);
    else if(type==='checkbox'){if(value==='Yes'||value==='true'||value==='on')field.check();else field.uncheck();}
    else if(type==='radio')field.select(value);
    else if(type==='dropdown'||type==='list')field.select(value);
  }
  if(flatten)form.flatten();
  return doc.save({addDefaultPage:false,updateFieldAppearances:true});
}

export type PdfComment={page:number;index:number;contents:string;author:string;rect:[number,number,number,number]};
export async function listComments(bytes:Uint8Array):Promise<PdfComment[]> {
  const doc=await PDFDocument.load(bytes,{updateMetadata:false,ignoreEncryption:true});const result:PdfComment[]=[];
  doc.getPages().forEach((page,pageIndex)=>{const annots=page.node.lookupMaybe(PDFName.of('Annots'),PDFArray);if(!annots)return;annots.asArray().forEach((ref,index)=>{const annot=doc.context.lookup(ref);if(!(annot instanceof PDFDict)||annot.get(PDFName.of('Subtype'))?.toString()!=='/Text')return;const contents=annot.lookupMaybe(PDFName.of('Contents'),PDFString)?.decodeText()||'';const author=annot.lookupMaybe(PDFName.of('T'),PDFString)?.decodeText()||'';const rect=annot.lookupMaybe(PDFName.of('Rect'),PDFArray)?.asArray().map((v:any)=>Number(v.numberValue))||[];if(rect.length===4)result.push({page:pageIndex,index,contents,author,rect:rect as PdfComment['rect']});});});return result;
}
export async function addComment(bytes:Uint8Array,pageIndex:number,contents:string,author='ZipDrop',x=36,y=36):Promise<Uint8Array>{
  const doc=await PDFDocument.load(bytes,{updateMetadata:false,ignoreEncryption:true});const page=doc.getPage(pageIndex);const context=doc.context;
  const annotation=context.obj({Type:PDFName.of('Annot'),Subtype:PDFName.of('Text'),Rect:context.obj([PDFNumber.of(x),PDFNumber.of(y),PDFNumber.of(x+24),PDFNumber.of(y+24)]),Contents:PDFString.of(contents.slice(0,10000)),T:PDFString.of(author.slice(0,200)),Name:PDFName.of('Comment'),C:context.obj([PDFNumber.of(1),PDFNumber.of(.85),PDFNumber.of(0)]),Open:false,State:PDFName.of('Unmarked')});
  const ref=context.register(annotation);let annots=page.node.lookupMaybe(PDFName.of('Annots'),PDFArray);if(!annots){annots=PDFArray.withContext(context);page.node.set(PDFName.of('Annots'),annots);}annots.push(ref);return doc.save({addDefaultPage:false,updateFieldAppearances:false});
}
export async function removeComments(bytes:Uint8Array):Promise<Uint8Array>{const doc=await PDFDocument.load(bytes,{updateMetadata:false,ignoreEncryption:true});for(const page of doc.getPages()){const annots=page.node.lookupMaybe(PDFName.of('Annots'),PDFArray);if(!annots)continue;const keep=annots.asArray().filter(ref=>{const annot=doc.context.lookup(ref);return !(annot instanceof PDFDict&&annot.get(PDFName.of('Subtype'))?.toString()==='/Text');});page.node.set(PDFName.of('Annots'),PDFArray.withContext(doc.context));const next=page.node.lookup(PDFName.of('Annots'),PDFArray)!;keep.forEach(ref=>next.push(ref));}return doc.save({addDefaultPage:false,updateFieldAppearances:false});}
