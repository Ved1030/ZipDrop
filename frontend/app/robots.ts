
import type { MetadataRoute } from "next";
import { canonicalUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  // Private, temporary and non-indexable routes
  const privatePaths = [
    "/api/",
    "/_vercel/",
    "/s/",
    "/share/",
    "/r/",
    "/temp/",
    "/editor?",
    "/receive",
    "/download",
  ];

  // Search engines and AI search crawlers
  const searchCrawlers = [
    "Googlebot",
    "Bingbot",
    "OAI-SearchBot",
    "PerplexityBot",
    "Claude-SearchBot",
  ];

  return {
    rules: [
      // Default crawler policy
      {
        userAgent: "*",
        allow: "/",
        disallow: privatePaths,
      },

      // Explicitly allow search and AI search crawlers
      {
        userAgent: searchCrawlers,
        allow: "/",
        disallow: privatePaths,
      },

      // Preserve existing Google AI training restriction
      {
        userAgent: "Google-Extended",
        disallow: "/",
      },
    ],

    // Official canonical sitemap
    sitemap: canonicalUrl("/sitemap.xml"),
  };
}
