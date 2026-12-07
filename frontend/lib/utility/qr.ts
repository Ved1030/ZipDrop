import { normalizeUrl, formatAdditionalPayload, type UrlMode } from "./qrPayloads";
export type { UrlMode } from "./qrPayloads";

export const QR_LIMIT = 2000;
export type QrInput =
  | {mode:UrlMode;url:string}
  | {mode:"sms"|"whatsapp";phone:string;message:string}
  | {mode:"vcard";name:string;phone:string;email:string;company:string;title:string;website:string}
  | {mode:"event";title:string;start:string;end:string;location:string;description:string}
  | {mode:"text";text:string}
  | {mode:"wifi";network:string;password:string;encryption:"WPA"|"WEP"|"nopass";hidden:boolean}
  | {mode:"email";recipient:string;subject:string;message:string};
export type QrSettings = {dark:string;light:string;transparent:boolean;margin:boolean|number;correction:"L"|"M"|"Q"|"H";size:number};
export const defaultQrSettings: QrSettings = {dark:"#173436",light:"#ffffff",transparent:false,margin:true,correction:"M",size:512};

export function qrPayload(input: QrInput) {
  const escape = (value:string) => value.replace(/[\\;,:"']|[\r\n]/g, character =>
    character==="\r" || character==="\n" ? character : "\\"+character);
  let payload:string;
  if(input.mode==="text") {
    if(!input.text.trim())throw new Error("Enter a link or text.");
    payload=input.text;
  } else if(input.mode==="wifi") {
    if(!input.network)throw new Error("Enter a Wi-Fi network name.");
    if(input.encryption!=="nopass" && !input.password)throw new Error("Enter the Wi-Fi password.");
    if(/[\r\n\u0000]/.test(input.network+(input.encryption!=="nopass" ? input.password : "")))throw new Error("Wi-Fi fields cannot contain line breaks or null characters.");
    payload = `WIFI:T:${input.encryption};S:${escape(input.network)};${input.encryption==="nopass" ? "" : `P:${escape(input.password)};`}${input.hidden ? "H:true;" : ""};`;
  } else if(input.mode==="email") {
    const email=input.recipient.trim();
    if(!/^[a-z\d.!#$%&'*+/=?^_`{|}~-]+@[a-z\d-]+(?:\.[a-z\d-]+)+$/i.test(email))throw new Error("Enter one valid email address.");
    if(input.recipient!==input.recipient.replace(/[\r\n]/g,"") || /[\r\n]/.test(input.subject))throw new Error("Email addresses and subjects must be on one line.");
    const at=email.lastIndexOf("@");
    const params=[];
    if(input.subject)params.push(`subject=${encodeURIComponent(input.subject)}`);
    if(input.message)params.push(`body=${encodeURIComponent(input.message.replace(/\r\n?|\n/g,"\r\n"))}`);
    payload=`mailto:${encodeURIComponent(email.slice(0,at))}${email.slice(at)}${params.length ? "?"+params.join("&") : ""}`;
  }
  else if("url" in input) payload=normalizeUrl(input.url,input.mode);
  else payload=formatAdditionalPayload(input);
  if([...payload].length>QR_LIMIT)throw new Error("The QR payload exceeds 2,000 characters.");
  return payload;
}

export async function generateQr(input:QrInput,settings:QrSettings,byteMode=false) {
  const payload=qrPayload(input);
  const {create}=await import("qrcode");
  let generated:ReturnType<typeof create>;
  try { generated=create(byteMode ? [{mode:"byte",data:new TextEncoder().encode(payload)}] : payload,{errorCorrectionLevel:settings.correction}); }
  catch {throw new Error("This content exceeds the QR capacity. Shorten it or choose a lower error correction level.");}
  const count=generated.modules.size;
  const size=settings.size;
  const margin=typeof settings.margin==="number" ? settings.margin : settings.margin ? 4 : 0;
  if(!Number.isInteger(margin)||margin<0||margin>12)throw new Error("Choose a margin from 0 to 12 modules.");
  if(!Number.isInteger(size) || size<128 || size>2048)throw new Error("Choose an export size from 128 to 2048 px.");
  const scale=Math.floor(size/(count+margin*2));
  if(scale<2)throw new Error("Choose a larger export size for this QR code.");
  if(!/^#[\da-f]{6}$/i.test(settings.dark) || !/^#[\da-f]{6}$/i.test(settings.light))throw new Error("Choose valid foreground and background colours.");
  const offset=Math.floor((size-count*scale)/2);
  const luminance=(hex:string)=>[1,3,5].reduce((sum,start,index)=>{
    const channel=Number.parseInt(hex.slice(start,start+2),16)/255;
    return sum+(channel<=0.04045 ? channel/12.92 : ((channel+0.055)/1.055)**2.4)*[0.2126,0.7152,0.0722][index];
  },0);
  const foreground=luminance(settings.dark),background=luminance(settings.transparent ? "#ffffff" : settings.light);
  const contrast=(background+0.05)/(foreground+0.05);
  const warnings=[];
  if(contrast<4.5)warnings.push("Use a darker foreground and lighter background for reliable scanning.");
  if(margin<4)warnings.push("A quiet margin improves scanning. Leave four modules of blank space around the code.");
  if(count>=65)warnings.push("This code is dense. Use a larger export size or shorten its content.");
  if(settings.transparent)warnings.push("Place the transparent code on a light, solid background.");
  return {payload,data:generated.modules.data,count,size,offset,scale,warnings};
}

export function qrRuns(data: ArrayLike<number>, count:number, render:(x:number,y:number,length:number)=>void){
  for(let y=0;y<count;y++){
    for(let x=0;x<count;x++){
      if(!data[y*count+x])continue;
      const start=x;
      while(x+1<count && data[y*count+x+1])x++;
      render(start,y,x-start+1);
    }
  }
}
