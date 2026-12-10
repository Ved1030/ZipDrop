import type { Metadata } from "next";
import { Bug, LockKeyhole, Mail } from "lucide-react";
import PublicPage from "@/components/public/PublicPage";
import ContactForm from "@/components/public/ContactForm";
import { CONTACT_EMAIL, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact ZipDrop – Support, Feedback and Privacy Requests",
  description: `Contact ZipDrop for support, bug reports, privacy requests and security concerns at ${CONTACT_EMAIL}.`,
  alternates: { canonical: `${SITE_URL}/contact` },
  openGraph: { title: "Contact ZipDrop", description: "Get help with ZipDrop or send feedback to the team.", url: `${SITE_URL}/contact`, siteName: "ZipDrop", type: "website", images: ["/og-image.png"] },
};

const structuredData = { "@context": "https://schema.org", "@type": "ContactPage", name: "Contact ZipDrop", description: "Contact ZipDrop for support, feedback, privacy and security requests.", url: `${SITE_URL}/contact`, mainEntity: { "@type": "Organization", name: "ZipDrop", email: CONTACT_EMAIL } };

export default function ContactPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      <PublicPage eyebrow="Contact ZipDrop" title="We’re here to help." description={`Tell us what you need and we’ll point you in the right direction. For the fastest response, email us directly at ${CONTACT_EMAIL}.`} icon="message">
        <div className="zd-public-grid">
          <section className="zd-public-card">
            <h2>Contact us</h2>
            <div className="zd-contact-method"><Mail size={21} aria-hidden="true" /><div><h3>Email support</h3><p>For general questions, support and feedback, write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p></div></div>
            <div className="zd-contact-method"><Bug size={21} aria-hidden="true" /><div><h3>Bug reports</h3><p>Tell us what you were trying to do, what happened and which browser or device you used.</p></div></div>
            <div className="zd-contact-method"><LockKeyhole size={21} aria-hidden="true" /><div><h3>Privacy and security</h3><p>Use the subject “Privacy request” or “Security issue” and include only the details needed to investigate.</p></div></div>
            <p className="zd-form-hint" style={{ marginTop: 16 }}>ZipDrop does not have accounts. If your message relates to a share, include its four-character code only when necessary.</p>
          </section>
          <section className="zd-public-card"><h2>Send a message</h2><p className="zd-form-hint" style={{ marginBottom: 18 }}>Required fields are marked by the browser. This form is frontend-only for now and does not send email yet.</p><ContactForm /></section>
        </div>
      </PublicPage>
    </>
  );
}
