"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import TurnstileField, { getTurnstileSiteKey } from "@/components/public/TurnstileField";
import { createIdempotencyKey, publicApiUrl } from "@/lib/publicApi";

type Notice = { type: "success" | "error"; text: string } | null;

export default function ContactForm() {
  const [notice, setNotice] = useState<Notice>(null);
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!getTurnstileSiteKey()) { setNotice({ type: "error", text: "Human verification is not configured. Please try again later." }); return; }
    if (!turnstileToken) { setNotice({ type: "error", text: "Please complete the human verification before sending." }); return; }
    if (!form.reportValidity() || submitting) return;
    const values = new FormData(form);
    setSubmitting(true);
    setNotice(null);
    try {
      const response = await fetch(publicApiUrl("/api/contact"), {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": createIdempotencyKey() },
        body: JSON.stringify({
          name: values.get("name"),
          email: values.get("email"),
          subject: values.get("subject"),
          category: values.get("category"),
          message: values.get("message"),
          turnstileToken,
        }),
      });
      const result = await response.json().catch(() => null) as { success?: boolean; error?: string } | null;
      if (!response.ok || result?.success !== true) throw new Error(result?.error || "We could not send your message. Please try again.");
      form.reset();
      setTurnstileToken("");
      setTurnstileResetKey((value) => value + 1);
      setNotice({ type: "success", text: "Thanks — your message was sent. We’ll get back to you as soon as possible." });
    } catch (error) {
      setNotice({ type: "error", text: error instanceof Error ? error.message : "We could not send your message. Please try again." });
    } finally {
      setSubmitting(false);
    }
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
      <TurnstileField key={turnstileResetKey} onToken={setTurnstileToken} />
      {notice ? <p className={`zd-form-notice ${notice.type}`} role="status">{notice.text}</p> : null}
      <button type="submit" className="zd-public-button" disabled={submitting}><Send size={17} aria-hidden="true" /> {submitting ? "Sending…" : "Send Message"}</button>
    </form>
  );
}
