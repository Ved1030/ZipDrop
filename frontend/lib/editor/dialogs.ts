export interface EditorDialogRequest {title:string;message?:string;value?:string;confirm?:boolean;notice?:boolean;resolve:(value:string|null)=>void}
function request(options:Omit<EditorDialogRequest,'resolve'>):Promise<string|null>{
  return new Promise(resolve=>{if(!document.querySelector('[data-editor-dialog-host]')){resolve(null);return;}window.dispatchEvent(new CustomEvent('zipdrop:dialog',{detail:{...options,resolve}}));});
}
export const askText=(title:string,value='')=>request({title,value});
export const askConfirm=async(message:string)=>await request({title:'Confirm action',message,confirm:true})!==null;
export const showMessage=(message:string)=>request({title:'ZipDrop editor',message,notice:true});
