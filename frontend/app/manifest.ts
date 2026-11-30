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
      { src: "/icon-192x192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }
    ],
    categories: ["utilities", "productivity", "business"]
  };
}
