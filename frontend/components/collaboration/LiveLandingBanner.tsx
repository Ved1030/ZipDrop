"use client";

import { useState } from "react";
import { ArrowRight, Check, Users } from "lucide-react";
import CollaborationDialog from "./CollaborationDialog";
import styles from "./live-banner.module.css";

export default function LiveLandingBanner() {
  const [open, setOpen] = useState(false);
  return <section className={styles.banner} aria-labelledby="zipdrop-live-title">
    <span className={styles.icon} aria-hidden="true"><Users size={24}/></span>
    <div className={styles.body}>
      <div className={styles.brand}><strong>ZipDrop Live</strong><span>New</span></div>
      <h2 id="zipdrop-live-title">Edit together. Just share a code.</h2>
      <p>Collaborate on Word documents in real time using a six-digit code. No accounts, email addresses or sign-ups required.</p>
      <ul>{["Real-time editing", "Six-digit collaboration codes", "Host approval", "No sign-up required"].map(item =>
        <li key={item}><Check size={15} aria-hidden="true"/>{item}</li>)}</ul>
    </div>
    <button type="button" className={styles.cta} onClick={()=>setOpen(true)}>Join Collaboration <ArrowRight size={17}/></button>
    {open && <CollaborationDialog joinOnly onClose={()=>setOpen(false)}/>}
  </section>;
}
