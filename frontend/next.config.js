/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: __dirname,
  ...(process.env.ZIPDROP_BUILD_DIR ? { distDir: process.env.ZIPDROP_BUILD_DIR } : {}),
  async redirects() {
    return [
      // Redirect old PDF compression URL to primary URL
      {
        source: "/compression/compress-pdf",
        destination: "https://www.getzipdrop.com/compression/pdf",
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
    ];
  },

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
    ],
  },
};

module.exports = nextConfig;
