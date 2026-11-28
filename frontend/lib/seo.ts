import { SITE_NAME, SITE_URL } from "@/lib/site";

export function canonicalUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_URL}${normalized === "/" ? "/" : normalized.replace(/\/$/, "")}`;
}

export function absoluteUrl(path: string): string {
  return canonicalUrl(path);
}

export interface PageSeoOptions {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
}

export function toolMetadata({ title, description, path, keywords = [] }: PageSeoOptions) {
  const url = canonicalUrl(path);
  return {
    title,
    description,
    keywords,
    authors: [{ name: "Ved Mehta" }, { name: "Virti Panchamia" }],
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: SITE_NAME,
      type: "website" as const,
      locale: "en_US",
      images: ["/og-image.png"],
    },
    twitter: {
      card: "summary_large_image" as const,
      title,
      description,
      images: ["/og-image.png"],
    },
  };
}

export interface Faq {
  question: string;
  answer: string;
}

export interface SoftwareApplicationInput {
  name: string;
  path: string;
  description: string;
  applicationCategory: string;
  featureList?: string[];
  operatingSystem?: string;
  offers?: {
    price: string;
    priceCurrency: string;
    availability: string;
  };
}

export function softwareApplicationJsonLd({
  name,
  path,
  description,
  applicationCategory,
  featureList = [],
  operatingSystem = "Web",
  offers = {
    price: "0",
    priceCurrency: "USD",
    availability: "https://schema.org/InStock",
  },
}: SoftwareApplicationInput) {
  const url = canonicalUrl(path);
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name,
    url,
    applicationCategory,
    operatingSystem,
    inLanguage: "en",
    isAccessibleForFree: true,
    description,
    offers: {
      "@type": "Offer",
      ...offers,
    },
    creator: {
      "@type": "Organization",
      name: SITE_NAME,
      url: `${SITE_URL}/`,
    },
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      url: `${SITE_URL}/`,
    },
    featureList,
  };
}

export function faqPageJsonLd(faqs: Faq[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

export function howToJsonLd(name: string, path: string, steps: string[]) {
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: `How to use ${name}`,
    description: `A step-by-step guide to using ${name} on ZipDrop.`,
    url: canonicalUrl(path),
    inLanguage: "en",
    step: steps.map((step, index) => {
      const split = step.indexOf(" — ");
      const heading = split > 0 ? step.slice(0, split) : `Step ${index + 1}`;
      const text = split > 0 ? step.slice(split + 3) : step;
      return {
        "@type": "HowToStep",
        position: index + 1,
        name: heading,
        text,
      };
    }),
  };
}

export function breadcrumbJsonLd(path: string, labels: string[]) {
  const segments = path.split("/").filter(Boolean);
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: `${SITE_URL}/`,
      },
      ...segments.map((segment, index) => ({
        "@type": "ListItem",
        position: index + 2,
        name: labels[index] ?? segment.replace(/-/g, " "),
        item: canonicalUrl(`/${segments.slice(0, index + 1).join("/")}`),
      })),
    ],
  };
}

export function webPageJsonLd({ name, description, path, image }: { name: string; description: string; path: string; image?: string }) {
  const url = canonicalUrl(path);
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    url,
    name,
    description,
    isPartOf: { "@id": `${SITE_URL}/#website` },
    about: { "@id": `${SITE_URL}/#software` },
    primaryImageOfPage: image
      ? {
          "@type": "ImageObject",
          url: image.startsWith("http") ? image : `${SITE_URL}${image}`,
          width: 1200,
          height: 630,
        }
      : undefined,
    inLanguage: "en",
  };
}

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    description: "ZipDrop is a free browser-based file-sharing and file utility platform available at getzipdrop.com. It allows users to transfer files and text between devices using a four-digit code, convert documents and images, compress PDF and image files, remove image backgrounds, and edit supported documents online without installing software.",
    logo: {
      "@type": "ImageObject",
      url: `${SITE_URL}/zipdrop-logo.png`,
      width: 2172,
      height: 724,
    },
    sameAs: ["https://github.com/Ved1030"],
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      email: "mehtaved12@gmail.com",
      availableLanguage: "English",
    },
    founder: [
      {
        "@type": "Person",
        "@id": `${SITE_URL}/#ved-mehta`,
        name: "Ved Mehta",
        url: "https://www.linkedin.com/in/ved140609/",
        sameAs: ["https://www.linkedin.com/in/ved140609/"],
        affiliation: {
          "@type": "CollegeOrUniversity",
          name: "DJ Sanghvi College of Engineering",
        },
      },
      {
        "@type": "Person",
        "@id": `${SITE_URL}/#virti-panchamia`,
        name: "Virti Panchamia",
        url: "https://www.linkedin.com/in/virti-panchamia-57a6b82a7/",
        sameAs: ["https://www.linkedin.com/in/virti-panchamia-57a6b82a7/"],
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
}

export function webSiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    description: "ZipDrop is a free browser-based file-sharing and file utility platform available at getzipdrop.com. It allows users to transfer files and text between devices using a four-digit code, convert documents and images, compress PDF and image files, remove image backgrounds, and edit supported documents online without installing software.",
    inLanguage: "en",
    publisher: {
      "@id": `${SITE_URL}/#organization`,
    },
  };
}

export function itemListJsonLd({ name, path, items }: { name: string; path: string; items: { name: string; url: string; position: number }[] }) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: item.position ?? index + 1,
      name: item.name,
      item: item.url.startsWith("http") ? item.url : canonicalUrl(item.url),
    })),
  };
}