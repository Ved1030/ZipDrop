export const PICKER_ORIGIN='https://www.getzipdrop.com';
export const PICKER_PATH='/extension-drive-picker';
export const PICKER_SESSION='drivePickerSession';
export const PICKER_RESULT='drivePickerResult';
export type PickerTarget='popup'|'panel';
export type PickerSession={id:string;remaining:number;target:PickerTarget;windowId?:number;state:'opening'|'picking'|'importing'|'complete'|'error';message?:string};
export function validPickerSender(url:string|undefined,windowId:number|undefined,session:PickerSession|undefined,id:unknown){
  if(!url||!session||typeof id!=='string'||id!==session.id||windowId===undefined||windowId!==session.windowId)return false;
  try{const parsed=new URL(url);return parsed.origin===PICKER_ORIGIN&&parsed.pathname===PICKER_PATH;}catch{return false;}
}
export function validPickerIds(value:unknown):value is string[]{
  return Array.isArray(value)&&value.length>0&&value.length<=1000&&value.every(id=>typeof id==='string'&&/^[A-Za-z0-9_-]{5,200}$/.test(id))&&new Set(value).size===value.length;
}
