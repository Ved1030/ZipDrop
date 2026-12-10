"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { CONTACT_EMAIL } from "@/lib/site";

export default function ContactForm() {
  const [notice, setNotice] = useState("");

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(`The contact form is not connected yet. Please email ${CONTACT_EMAIL} so your message reaches us.`);
  }

  return (
    <form className="zd-form" onSubmit={handleSubmit}>
      <div className="zd-form-row">
        <div className="zd-form-field"><label htmlFor="contact-name">Full name</label><input id="contact-name" name="name" autoComplete="name" required /></div>
        <div className="zd-form-field"><label htmlFor="contact-email">Email address</label><input id="contact-email" name="email" type="email" autoComplete="email" required /></div>
      </div>
      <div className="zd-form-field"><label htmlFor="contact-subject">Subject</label><input id="contact-subject" name="subject" required /></div>
      <div className="zd-form-field"><label htmlFor="contact-category">Category</label><select id="contact-category" name="category" defaultValue="general"><option value="general">General Enquiry</option><option value="support">Technical Support</option><option value="bug">Bug Report</option><option value="privacy">Privacy Request</option><option value="security">Security Issue</option><option value="other">Other</option></select></div>
      <div className="zd-form-field"><label htmlFor="contact-message">Message</label><textarea id="contact-message" name="message" required /><p className="zd-form-hint">Please include the tool, browser and steps to reproduce if you are reporting a problem.</p></div>
      {notice ? <p className="zd-form-notice" role="status">{notice}</p> : null}
      <button type="submit" className="zd-public-button"><Send size={17} aria-hidden="true" /> Send Message</button>
    </form>
  );
}
