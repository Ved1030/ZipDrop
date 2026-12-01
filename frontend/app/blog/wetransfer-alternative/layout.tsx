import type { Metadata } from "next";
import { SITE_URL } from "@/lib/site";

const url = `${SITE_URL}/blog/wetransfer-alternative`;
const title = "Free WeTransfer Alternative for Fast File Sharing";
const description =
  "ZipDrop is a free WeTransfer alternative for sending files with a 4-character code. No account, no email, and no compression, so quality is preserved.";

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: url,
  },
  openGraph: {
    title,
    description,
    url,
    siteName: "ZipDrop",
    type: "article",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: title,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/og-image.png"],
  },
};

export default function WetransferAlternativeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
