export const runtime = "nodejs";
export const maxDuration = 60;

import { NextRequest, NextResponse } from "next/server";

const ALLOWED_HOSTS = [
  "supabase.co",
  "supabase.in",
];

function isAllowedUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.username || parsed.password || parsed.hash) return false;
    // Permit only the configured ZipDrop API's individual download route.
    // The origin comes from trusted deployment configuration, never the request.
    const api = new URL(process.env.NEXT_PUBLIC_API_URL || "https://api.getzipdrop.com");
    if (parsed.origin === api.origin && /^\/download\/[A-Z0-9]{4}\/\d+$/.test(parsed.pathname) && !parsed.search) {
      return api.protocol === "https:" || (process.env.NODE_ENV !== "production" && api.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(api.hostname));
    }
    return parsed.protocol === "https:" && ALLOWED_HOSTS.some((host) => parsed.hostname === host || parsed.hostname.endsWith("." + host));
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const fileUrl = searchParams.get("url");
  const filename = searchParams.get("filename") || "file";

  if (!fileUrl) {
    return NextResponse.json({ error: "Missing url parameter" }, { status: 400 });
  }

  if (!isAllowedUrl(fileUrl)) {
    return NextResponse.json({ error: "Invalid or unauthorized file URL" }, { status: 400 });
  }

  try {
    const response = await fetch(fileUrl, {
      redirect: "error",
      cache: "no-store",
      headers: {
        "User-Agent": "ZipDrop/1.0",
      },
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: `Failed to fetch file: ${response.status} ${response.statusText}` },
        { status: response.status }
      );
    }

    const contentType = response.headers.get("content-type") || "application/octet-stream";
    const contentLength = response.headers.get("content-length");
    const headers = new Headers();
    headers.set("Content-Type", contentType);
    headers.set("Content-Disposition", `inline; filename="${filename.replace(/[^a-zA-Z0-9._ -]/g, "_")}"`);
    if (contentLength) headers.set("Content-Length", contentLength);
    // Proxy responses can contain user-selected files. Avoid shared or
    // browser caching of a private file response.
    headers.set("Cache-Control", "private, no-store");
    headers.set("Access-Control-Allow-Origin", "*");

    return new NextResponse(response.body, { headers });
  } catch {
    return NextResponse.json(
      { error: "Failed to proxy file" },
      { status: 500 }
    );
  }
}

export async function HEAD(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const fileUrl = searchParams.get("url");

  if (!fileUrl || !isAllowedUrl(fileUrl)) {
    return NextResponse.json({ error: "Invalid or unauthorized file URL" }, { status: 400 });
  }

  try {
    const response = await fetch(fileUrl, { method: "HEAD", redirect: "error", cache: "no-store" });

    if (!response.ok) {
      return new NextResponse(null, { status: response.status });
    }

    const headers = new Headers();
    headers.set("Content-Type", response.headers.get("content-type") || "application/octet-stream");
    headers.set("Content-Length", response.headers.get("content-length") || "0");
    headers.set("Cache-Control", "private, no-store");
    headers.set("Access-Control-Allow-Origin", "*");

    return new NextResponse(null, { headers });
  } catch {
    return NextResponse.json({ error: "Failed to proxy file" }, { status: 500 });
  }
}
