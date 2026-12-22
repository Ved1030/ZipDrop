import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import Script from "next/script";
import SiteFooter from "@/components/SiteFooter";
import SiteSeoAutoContent from "@/components/seo/DeferredSiteSeoAutoContent";
import AutoProcessedFileShareCta from "@/components/seo/ProcessedFileShareCta";
import InternalTrafficMarker from "@/components/analytics/InternalTrafficMarker";
import ToolPageHost from "@/components/tool/ToolPageHost";
import {
  AUTHORS,
  BRAND_DESCRIPTION,
  CONTACT_EMAIL,
  OG_IMAGE,
  SITE_NAME,
  SITE_DESCRIPTION,
  SITE_URL,
} from "@/lib/site";

// Keep the site's interface typography self-hosted and consistent across every route.
// Document/editor content can still opt into a user-selected font inside its own canvas.
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
  preload: true,
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),

  title: {
    default: "ZipDrop – File Sharing, PDF & Image Tools",
    template: "%s | ZipDrop",
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,

  keywords: [
    "ZipDrop",
    "ZipDrop file sharing",
    "ZipDrop file converter",
    "ZipDrop compression",
    "getzipdrop",
    "file sharing getzipdrop",
    "file compression getzipdrop",
    "file sharing",
    "text sharing",
    "file transfer",
    "share files online",
    "4-character code sharing",
    "online file converter",
    "compress PDF",
    "compress images",
    "remove background",
    "edit documents online",
    "convert PDF to Word",
  ],

  authors: [
    { name: "Ved Mehta" },
    { name: "Virti Panchamia" },
  ],

  creator: "Ved Mehta, Virti Panchamia",
  publisher: "ZipDrop",

  robots: {
    index: true,
    follow: true,
    nocache: false,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },

  icons: {
    icon: [
      { url: "/favicon.ico?v=brand1", sizes: "16x16 32x32 48x48", type: "image/x-icon" },
      { url: "/favicon-16x16.png?v=brand1", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png?v=brand1", sizes: "32x32", type: "image/png" },
      { url: "/favicon-48x48.png?v=brand1", sizes: "48x48", type: "image/png" },
      { url: "/branding/zipdrop-icon-96.png?v=brand1", sizes: "96x96", type: "image/png" },
    ],
    shortcut: "/favicon-32x32.png?v=brand1",
    apple: "/apple-touch-icon.png?v=brand1",
  },

  openGraph: {
    title: "ZipDrop – File Sharing, PDF & Image Tools",
    description: SITE_DESCRIPTION,
    url: `${SITE_URL}/`,
    siteName: SITE_NAME,
    images: [
      {
        url: OG_IMAGE,
        width: 1200,
        height: 630,
        alt: "ZipDrop — share files and text with a four-character code",
      },
    ],
    locale: "en_US",
    type: "website",
  },

  twitter: {
    card: "summary_large_image",
    title: "ZipDrop – File Sharing, PDF & Image Tools",
    description: SITE_DESCRIPTION,
    images: [OG_IMAGE],
  },

  category: "technology",
  alternates: {
    canonical: `${SITE_URL}/`,
  },
};

// Keep the homepage's canonical title explicit while retaining the shared title template.
metadata.title = {
  default: "Free File Sharing, PDF & Word Editor - No Sign-Up | ZipDrop",
  template: "%s | ZipDrop",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const adsenseClient = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;

  const organizationData = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    description: BRAND_DESCRIPTION,
    logo: {
      "@type": "ImageObject",
      url: `${SITE_URL}/branding/zipdrop-icon-512.png`,
      width: 512,
      height: 512,
    },
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      email: CONTACT_EMAIL,
      availableLanguage: "English",
    },
    founder: [
      {
        "@type": "Person",
        "@id": `${SITE_URL}/#ved-mehta`,
        name: AUTHORS[0].name,
        url: AUTHORS[0].linkedin,
        sameAs: [AUTHORS[0].linkedin],
        affiliation: {
          "@type": "CollegeOrUniversity",
          name: "DJ Sanghvi College of Engineering",
        },
      },
      {
        "@type": "Person",
        "@id": `${SITE_URL}/#virti-panchamia`,
        name: AUTHORS[1].name,
        url: AUTHORS[1].linkedin,
        sameAs: [AUTHORS[1].linkedin],
        affiliation: {
          "@type": "CollegeOrUniversity",
          name: "DJ Sanghvi College of Engineering",
        },
      },
    ],
    knowsAbout: [
      "File sharing",
      "Text sharing",
      "File conversion",
      "PDF compression",
      "Image compression",
      "Image background removal",
      "Online document editing",
    ],
  };

  const webSiteData = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  name: SITE_NAME,
  alternateName: "getzipdrop.com",
  url: `${SITE_URL}/`,
  description: BRAND_DESCRIPTION,
  inLanguage: "en",
  publisher: {
    "@id": `${SITE_URL}/#organization`,
  },
};

  return (
    <html lang="en" className={inter.variable}>
      <head>
        {/* ✅ Google Analytics */}
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-N4017QP0HN"
          strategy="lazyOnload"
        />
        <Script id="google-analytics" strategy="lazyOnload">
          {`
        if (window.location.hostname === 'www.getzipdrop.com') {
          window.dataLayer = window.dataLayer || [];
          window.gtag = window.gtag || function(){ window.dataLayer.push(arguments); };
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', 'G-N4017QP0HN');
        }
      `}
        </Script>

        {/* Structured Data for Google - Organization */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(organizationData),
          }}
        />

        {/* Structured Data - WebSite */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(webSiteData),
          }}
        />
      </head>

      {/* Browser extensions may add attributes (for example cz-shortcut-listen) before hydration. */}
      <body className={inter.className} suppressHydrationWarning>
        <InternalTrafficMarker />
        {adsenseClient && (
          <Script
            id="google-adsense"
            strategy="afterInteractive"
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseClient}`}
            crossOrigin="anonymous"
          />
        )}
        <ToolPageHost>
          {children}
          <SiteSeoAutoContent />
          <AutoProcessedFileShareCta />
        </ToolPageHost>
        <SiteFooter />
        {process.env.NEXT_PUBLIC_ZIPDROP_CLOUDFLARE !== "1" && (
          <>
            <SpeedInsights />
            <Analytics />
          </>
        )}
      </body>
    </html>
  );
}
