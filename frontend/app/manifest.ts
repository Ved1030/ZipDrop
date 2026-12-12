import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ZipDrop",
    short_name: "ZipDrop",
    description: "Share files with a 4-character code, convert documents, compress PDFs and images, and edit files online.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait-primary",
    theme_color: "#078C91",
    background_color: "#FCFDFE",
    icons: [
      { src: "/favicon-16x16.png?v=20261212-favicon3", sizes: "16x16", type: "image/png" },
      { src: "/favicon-32x32.png?v=20261212-favicon3", sizes: "32x32", type: "image/png" },
      { src: "/favicon-48x48.png?v=20261212-favicon3", sizes: "48x48", type: "image/png" },
      { src: "/icon-192x192.png?v=20261212-favicon3", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon-512x512.png?v=20261212-favicon3", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/apple-touch-icon.png?v=20261212-favicon3", sizes: "180x180", type: "image/png" }
    ],
    categories: ["utilities", "productivity", "business"]
  };
}
