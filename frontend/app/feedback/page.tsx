import type { Metadata } from "next";
import PublicPage from "@/components/public/PublicPage";
import FeedbackForm from "@/components/public/FeedbackForm";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Send Feedback – ZipDrop",
  description: "Share feedback, feature ideas and UI suggestions to help make ZipDrop better.",
  alternates: { canonical: `${SITE_URL}/feedback` },
  openGraph: { title: "Send Feedback – ZipDrop", description: "Help us improve ZipDrop with your feedback.", url: `${SITE_URL}/feedback`, siteName: "ZipDrop", type: "website", images: ["/og-image.png"] },
};

export default function FeedbackPage() {
  return <PublicPage eyebrow="Feedback" title="Help us make ZipDrop better." description="Tell us what you enjoyed, what felt difficult or what would make your next file task easier." icon="heart"><section className="zd-public-card" style={{ maxWidth: 700, margin: "0 auto" }}><p className="zd-form-hint" style={{ marginBottom: 18 }}>Your rating and message stay in this form for now. Submission is frontend-only and is not connected to an email or database yet.</p><FeedbackForm /></section></PublicPage>;
}
