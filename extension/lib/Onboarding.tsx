import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, ExternalLink, FileText, ScrollText, ShieldCheck } from 'lucide-react';
import { acceptPolicies, hasAcceptedPolicies, isCurrentAcceptance, POLICY_KEY, POLICY_URLS } from './policy';
import { requestHoverPermission, saveHoverPreference } from './hoverPermissions';

export function PolicyGate({popup, children}:{popup:boolean;children:React.ReactNode}) {
  const [accepted,setAccepted]=useState<boolean|null>(null);
  const [privacy,setPrivacy]=useState(false);
  const [terms,setTerms]=useState(false);
  const [hover,setHover]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{
    let alive=true, changed=false;
    const listener=(changes:Record<string,chrome.storage.StorageChange>, area:string)=>{
      if(area==='local' && POLICY_KEY in changes){changed=true;setAccepted(isCurrentAcceptance(changes[POLICY_KEY]?.newValue));}
    };
    chrome.storage.onChanged.addListener(listener);
    void hasAcceptedPolicies().then(v=>{if(alive&&!changed)setAccepted(v);},()=>{if(alive&&!changed){setAccepted(false);setError('Could not read your acceptance. Please try again.');}});
    return ()=>{alive=false;chrome.storage.onChanged.removeListener(listener);};
  },[]);
  async function submit(e:FormEvent){
    e.preventDefault();if(!privacy||!terms||saving)return;
    setSaving(true);setError('');
    try{
      // Request permission on the original submit gesture, before any await.
      const permission=hover?requestHoverPermission():Promise.resolve(false);
      const granted=await permission;
      await saveHoverPreference(granted,hover&&!granted);
      await acceptPolicies(privacy,terms);setAccepted(true);
    }
    catch{setError('Could not save your acceptance. Please try again.');}
    finally{setSaving(false);}
  }
  if(accepted)return <>{children}</>;
  return <main className={popup?'app popup onboarding':'app onboarding'}>
    <header className="onboarding-brand">
      <img className="onboarding-brand-icon" src="/icons/48.png" alt="" />
      <img className="onboarding-wordmark" src="/wordmark.png" alt="ZipDrop"/>
    </header>
    {accepted===null?<p role="status">Loading…</p>:<section>
      <div className="welcome-heading">
        <div className="welcome-icon"><ShieldCheck size={24} aria-hidden="true"/></div>
        <div><h2>Welcome to ZipDrop</h2><p>Secure file tools for your browser</p></div>
      </div>
      <div className="policy-links">
        <a href={POLICY_URLS.privacy} target="_blank" rel="noopener noreferrer"><FileText size={16} aria-hidden="true"/><span>Privacy Policy</span><ExternalLink size={12} aria-hidden="true"/></a>
        <a href={POLICY_URLS.terms} target="_blank" rel="noopener noreferrer"><ScrollText size={16} aria-hidden="true"/><span>Terms of Use</span><ExternalLink size={12} aria-hidden="true"/></a>
      </div>
      <form onSubmit={e=>void submit(e)} className="accept-form">
        <div className="policy-consents">
          <label><input type="checkbox" checked={privacy} onChange={e=>setPrivacy(e.target.checked)}/> I agree to the Privacy Policy.</label>
          <label><input type="checkbox" checked={terms} onChange={e=>setTerms(e.target.checked)}/> I agree to the Terms of Use.</label>
        </div>
        <div className="hover-consent">
          <label><input type="checkbox" checked={hover} onChange={e=>setHover(e.target.checked)} aria-describedby="hover-consent-help"/> Enable website hover actions (recommended)</label>
          <p id="hover-consent-help">Optional. Allow ZipDrop to run on websites you visit to show actions beside supported files. You can disable this in Settings.</p>
        </div>
        <button className="primary" disabled={!privacy||!terms||saving} type="submit">Agree &amp; Continue <ArrowRight size={17} aria-hidden="true"/></button>
      </form>
      {error&&<p role="alert">{error}</p>}
    </section>}
  </main>;
}
