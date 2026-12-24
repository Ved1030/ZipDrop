import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react';
import { Search, ShieldCheck, Inbox, AlertCircle } from 'lucide-react';
import { validCode } from './core';

const normalize=(value:string)=>value.replace(/[^a-z0-9]/gi,'').toUpperCase();

export function ReceiveCode({code,onChange,busy,onReceive,error='',retrySeconds=0}:{code:string;onChange:(code:string)=>void;busy:boolean;onReceive:()=>void;error?:string;retrySeconds?:number}){
  const [digits,setDigits]=useState(()=>Array.from({length:4},(_,i)=>code[i]||''));
  const inputs=useRef<Array<HTMLInputElement|null>>([]);
  useEffect(()=>{
    setDigits(previous=>previous.join('')===code?previous:Array.from({length:4},(_,i)=>code[i]||''));
  },[code]);
  function update(index:number,text:string){
    const chars=normalize(text).slice(0,4-index).split('');
    const next=[...digits];
    if(!chars.length)next[index]='';
    else chars.forEach((char,i)=>{next[index+i]=char;});
    setDigits(next);onChange(next.join(''));
    if(chars.length)inputs.current[Math.min(3,index+chars.length)]?.focus();
  }
  function paste(event:ClipboardEvent<HTMLInputElement>,index:number){
    event.preventDefault();
    const text=normalize(event.clipboardData.getData('text'));
    if(text)update(text.length>=4?0:index,text);
  }
  function key(event:KeyboardEvent<HTMLInputElement>,index:number){
    if(event.key==='Backspace'&&!digits[index]&&index>0){
      event.preventDefault();inputs.current[index-1]?.focus();update(index-1,'');
    }else if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){
      event.preventDefault();
      const next=event.key==='Home'?0:event.key==='End'?3:Math.max(0,Math.min(3,index+(event.key==='ArrowLeft'?-1:1)));
      inputs.current[next]?.focus();
    }
  }
  function submit(event:FormEvent){event.preventDefault();if(!busy&&!retrySeconds&&validCode(code))onReceive();}
  return <section className="receive-panel">
    <div className="receive-heading"><span className="receive-icon"><Inbox size={21}/></span><div><h2>Receive</h2><p>Enter a code to retrieve</p></div><span className="secure-badge"><ShieldCheck size={13}/> Secure</span></div>
    <form onSubmit={submit} className="receive-form">
      <p>Enter the 4-character code from the sender.</p>
      <div className="code-inputs" role="group" aria-label="Four-character code">
        {digits.map((digit,index)=><input key={index} ref={element=>{inputs.current[index]=element;}}
          aria-label={'Code character '+(index+1)} value={digit} maxLength={4} autoComplete={index===0?'one-time-code':'off'}
          className={digit?'code-filled':undefined} autoCapitalize="characters" spellCheck={false} onFocus={e=>e.currentTarget.select()}
          onChange={e=>update(index,e.target.value)} onPaste={e=>paste(e,index)} onKeyDown={e=>key(e,index)} />)}
      </div>
      <button type="submit" className="primary" disabled={busy||!!retrySeconds||!validCode(code)}><Search size={16}/> {busy?'Receiving…':'Receive'}</button>
      {(error||retrySeconds>0)&&<div className="receive-alert" role="alert"><AlertCircle size={18} aria-hidden="true"/><div>{error||'Too many requests. Please wait before trying again.'}{retrySeconds>0&&<p>Try again in {retrySeconds}s.</p>}</div></div>}
    </form>
  </section>;
}
