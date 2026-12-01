import type { Metadata } from "next";
import { SITE_URL } from "@/lib/site";

const url = `${SITE_URL}/blog/share-files-between-devices`;
const title = "How to Share Files Between Devices – Free 4-character code Method";
const description =
  "Share files between phones, laptops, tablets and desktops with ZipDrop's 4-character code. No USB cables, accounts or complicated setup required.";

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

export default function ShareFilesBetweenDevicesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
