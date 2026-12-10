"use client";

import { Star, Send } from "lucide-react";
import { useState } from "react";
import { CONTACT_EMAIL } from "@/lib/site";

export default function FeedbackForm() {
  const [rating, setRating] = useState(0);
  const [notice, setNotice] = useState("");
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rating) { setNotice("Please choose a star rating before submitting."); return; }
    setNotice(`Feedback submission is not connected yet. Please email ${CONTACT_EMAIL} if you would like to send this feedback now.`);
  }
  return <form className="zd-form" onSubmit={handleSubmit}>
    <div className="zd-form-field"><label>Overall experience</label><div className="zd-rating" aria-label="Overall experience rating">{[1, 2, 3, 4, 5].map((value) => <button type="button" key={value} className={value <= rating ? "selected" : ""} onClick={() => setRating(value)} aria-label={`${value} star${value === 1 ? "" : "s"}`} aria-pressed={value === rating}><Star size={19} aria-hidden="true" /></button>)}</div></div>
    <div className="zd-form-field"><label htmlFor="feedback-category">Feedback category</label><select id="feedback-category" name="category" defaultValue="suggestion"><option value="suggestion">Suggestion</option><option value="feature">Feature Request</option><option value="bug">Bug Report</option><option value="ui">UI/UX Improvement</option><option value="general">General Feedback</option></select></div>
    <div className="zd-form-field"><label htmlFor="feedback-tool">Tool (optional)</label><select id="feedback-tool" name="tool" defaultValue=""><option value="">Select a tool</option><option>File Sharing</option><option>PDF Tools</option><option>Document Tools</option><option>Image Tools</option><option>Compression Tools</option><option>Text Tools</option><option>Utility Tools</option><option>Online Editor</option></select></div>
    <div className="zd-form-row"><div className="zd-form-field"><label htmlFor="feedback-name">Name (optional)</label><input id="feedback-name" name="name" autoComplete="name" /></div><div className="zd-form-field"><label htmlFor="feedback-email">Email (optional)</label><input id="feedback-email" name="email" type="email" autoComplete="email" /></div></div>
    <div className="zd-form-field"><label htmlFor="feedback-message">Your feedback</label><textarea id="feedback-message" name="message" required placeholder="Tell us what worked well or what we could improve." /></div>
    {notice ? <p className="zd-form-notice" role="status">{notice}</p> : null}
    <button type="submit" className="zd-public-button"><Send size={17} aria-hidden="true" /> Submit feedback</button>
  </form>;
}
