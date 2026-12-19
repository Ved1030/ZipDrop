import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "Online File Converter – PDF, Word & Excel";
const DESCRIPTION =
  "Convert PDF, Word, Excel, PowerPoint, image and text files online with ZipDrop. Choose from 27+ browser tools without an account or software install.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion",
  keywords: [
    "file converter getzipdrop",
    "file conversion getzipdrop",
    "png to jpg getzipdrop",
    "pdf to word getzipdrop",
    "zipdrop file converter",
    "online file converter free",
    "convert pdf to word online",
  ],
});

export default function ConversionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
