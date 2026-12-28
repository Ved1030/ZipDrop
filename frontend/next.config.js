const isCloudflareBuild = process.env.NEXT_PUBLIC_ZIPDROP_CLOUDFLARE === "1";
const backendUrl = "https://api.getzipdrop.com";

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: __dirname,
  ...(process.env.ZIPDROP_BUILD_DIR ? { distDir: process.env.ZIPDROP_BUILD_DIR } : {}),
  async redirects() {
    return [
      ...(isCloudflareBuild ? [
        {
          source: "/api/convert/:tool(jpg-to-pdf|png-to-pdf|images-to-pdf|pdf-to-jpg|pdf-to-png|pdf-to-word|word-to-pdf)",
          destination: `${backendUrl}/convert/:tool`,
          permanent: false,
        },
        { source: "/api/convert-pdf-to-docx", destination: `${backendUrl}/convert-pdf-to-docx`, permanent: false },
        { source: "/api/send", destination: `${backendUrl}/resend`, permanent: false },
      ] : []),
      ...[
        ["file-sharing-websites", "best-file-sharing-website"],
        ["transfer-files-online", "free-file-transfer-online"],
        ["share-files-online", "free-file-transfer-online"],
        ["upload-and-share-files", "free-file-transfer-online"],
        ["transfer-files-between-any-device", "free-file-transfer-online"],
        ["phone-to-pc-file-transfer", "mobile-to-pc-file-transfer"],
      ].map(([source, destination]) => ({
        source: `/blog/${source}`,
        destination: `/blog/${destination}`,
        permanent: true,
      })),
      // Redirect old PDF compression URL to primary URL
      {
        source: "/compression/compress-pdf",
        destination: "https://www.getzipdrop.com/compression/pdf",
        permanent: true,
      },
      // Redirect the non-indexable legacy privacy URL to the canonical policy page.
      {
        source: "/privacy",
        destination: "/privacy-policy",
        permanent: true,
      },
      // Canonical category roots. Keep legacy nested URLs discoverable with 308 redirects.
      {
        source: "/conversion/text-tools",
        destination: "/text-tools",
        permanent: true,
      },
      {
        source: "/conversion/text-tools/:path*",
        destination: "/text-tools/:path*",
        permanent: true,
      },
      {
        source: "/conversion/utility-tools",
        destination: "/utility-tools",
        permanent: true,
      },
      {
        source: "/conversion/utility-tools/:path*",
        destination: "/utility-tools/:path*",
        permanent: true,
      },
      {
        source: "/conversion/pdf-tools",
        destination: "/pdf-tools",
        permanent: true,
      },
      {
        source: "/conversion/pdf-tools/:path*",
        destination: "/pdf-tools/:path*",
        permanent: true,
      },
      {
        source: "/online-editor",
        destination: "/editor",
        permanent: true,
      },

      // Redirect Vercel domain to official domain
      {
        source: "/:path*",
        has: [{ type: "host", value: "zip-drop.vercel.app" }],
        destination: "https://www.getzipdrop.com/:path*",
        permanent: true,
      },

      // Redirect non-www domain to www domain
      {
        source: "/:path*",
        has: [{ type: "host", value: "getzipdrop.com" }],
        destination: "https://www.getzipdrop.com/:path*",
        permanent: true,
      },

      // Canonicalize the Cloudflare Workers hostname while preserving the path.
      {
        source: "/:path*",
        has: [{ type: "host", value: "zipdrop.getzipdrop.workers.dev" }],
        destination: "https://www.getzipdrop.com/:path*",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/zipdrop-logo.webp",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/zipdrop-logo.png",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },

  images: {
    ...(isCloudflareBuild ? { unoptimized: true } : {}),
    qualities: [75, 100],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
    ],
  },
};

module.exports = nextConfig;
