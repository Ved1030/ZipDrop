"use client";

import { Star, Send } from "lucide-react";
import { useState } from "react";
import TurnstileField, { getTurnstileSiteKey } from "@/components/public/TurnstileField";
import { createIdempotencyKey, publicApiUrl } from "@/lib/publicApi";

type Notice = { type: "success" | "error"; text: string } | null;

export default function FeedbackForm() {
  const [rating, setRating] = useState(0);
  const [notice, setNotice] = useState<Notice>(null);
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!rating) { setNotice({ type: "error", text: "Please choose a star rating before submitting." }); return; }
    if (!getTurnstileSiteKey()) { setNotice({ type: "error", text: "Human verification is not configured. Please try again later." }); return; }
    if (!turnstileToken) { setNotice({ type: "error", text: "Please complete the human verification before sending." }); return; }
    if (!form.reportValidity() || submitting) return;
    const values = new FormData(form);
    setSubmitting(true);
    setNotice(null);
    try {
      const response = await fetch(publicApiUrl("/api/feedback"), {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": createIdempotencyKey() },
        body: JSON.stringify({
          rating,
          category: values.get("category"),
          tool: values.get("tool"),
          name: values.get("name"),
          email: values.get("email"),
          message: values.get("message"),
          turnstileToken,
        }),
      });
      const result = await response.json().catch(() => null) as { success?: boolean; error?: string } | null;
      if (!response.ok || result?.success !== true) throw new Error(result?.error || "We could not send your feedback. Please try again.");
      form.reset();
      setRating(0);
      setTurnstileToken("");
      setTurnstileResetKey((value) => value + 1);
      setNotice({ type: "success", text: "Thanks — your feedback was sent." });
    } catch (error) {
      setNotice({ type: "error", text: error instanceof Error ? error.message : "We could not send your feedback. Please try again." });
    } finally {
      setSubmitting(false);
    }
  }

  return <form className="zd-form" onSubmit={handleSubmit}>
    <div className="zd-form-field"><label>Overall experience</label><div className="zd-rating" aria-label="Overall experience rating">{[1, 2, 3, 4, 5].map((value) => <button type="button" key={value} className={value <= rating ? "selected" : ""} onClick={() => setRating(value)} aria-label={`${value} star${value === 1 ? "" : "s"}`} aria-pressed={value === rating}><Star size={19} aria-hidden="true" /></button>)}</div></div>
    <div className="zd-form-field"><label htmlFor="feedback-category">Feedback category</label><select id="feedback-category" name="category" defaultValue="suggestion"><option value="suggestion">Suggestion</option><option value="feature">Feature Request</option><option value="bug">Bug Report</option><option value="ui">UI/UX Improvement</option><option value="general">General Feedback</option></select></div>
    <div className="zd-form-field"><label htmlFor="feedback-tool">Tool (optional)</label><select id="feedback-tool" name="tool" defaultValue=""><option value="">Select a tool</option><option>File Sharing</option><option>PDF Tools</option><option>Document Tools</option><option>Image Tools</option><option>Compression Tools</option><option>Text Tools</option><option>Utility Tools</option><option>Online Editor</option></select></div>
    <div className="zd-form-row"><div className="zd-form-field"><label htmlFor="feedback-name">Name</label><input id="feedback-name" name="name" autoComplete="name" required maxLength={120} pattern={".*\\S.*"} title="Please enter your name." /></div><div className="zd-form-field"><label htmlFor="feedback-email">Email (optional)</label><input id="feedback-email" name="email" type="email" autoComplete="email" /></div></div>
    <div className="zd-form-field"><label htmlFor="feedback-message">Your feedback</label><textarea id="feedback-message" name="message" required placeholder="Tell us what worked well or what we could improve." /></div>
    <TurnstileField key={turnstileResetKey} onToken={setTurnstileToken} />
    {notice ? <p className={`zd-form-notice ${notice.type}`} role="status">{notice.text}</p> : null}
    <button type="submit" className="zd-public-button" disabled={submitting}><Send size={17} aria-hidden="true" /> {submitting ? "Sending…" : "Submit feedback"}</button>
  </form>;
}
