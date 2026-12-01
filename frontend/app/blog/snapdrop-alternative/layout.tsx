import type { Metadata } from "next";
import { SITE_URL } from "@/lib/site";

const url = `${SITE_URL}/blog/snapdrop-alternative`;
const title = "Best Snapdrop Alternative in 2026 – Share Files Across Devices";
const description =
  "Looking for a Snapdrop alternative? ZipDrop shares files and text between devices with a 4-character code, across different networks, with no account or app required.";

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

export default function SnapdropAlternativeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
