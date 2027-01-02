# ZipDrop — Phase 3: Performance & Technical SEO Report

_Scope: performance and technical-SEO optimization for the ZipDrop frontend (Next.js 15 App Router, deployed on Cloudflare Workers via OpenNext). Builds on completed Phase 1 (indexable `/zipdrop-live`, canonical fixes, internal linking) and Phase 2 (metadata, content, structured data, keyword map)._

**Live site:** https://www.getzipdrop.com
**Date:** 2027-01-02
**Constraints honored:** UI/branding preserved · no functionality removed · no security/privacy weakening · no VPS/Nginx/Cloudflare/DNS changes · no secrets read · free tools only · no fabricated measurements · no commit/push/deploy performed.

---

## 1. Executive summary

The codebase was already well-optimized in several areas that commonly cause performance problems (fonts, code-splitting, no heavy above-the-fold images). The highest-impact, measurable issues found were **infrastructure/config level, not render level**:

| # | Finding | Severity | Status |
|---|---------|----------|--------|
| 1 | Content-hashed static assets (`/_next/static/*`) and brand images served with `Cache-Control: public, max-age=0, must-revalidate` — browsers revalidate every immutable asset on every visit | High (repeat-visit cost) | **Fixed** (next.config + `public/_headers`) |
| 2 | No security headers on frontend responses (no HSTS, nosniff, Referrer-Policy, Permissions-Policy) | High (security posture) | **Fixed** (next.config) |
| 3 | `llms.txt` formatting: duplicate H1 on line 2, link lists as plain URLs (not Markdown links) | Low (GEO hygiene) | **Fixed** |
| 4 | `http://www.getzipdrop.com` not redirected to HTTPS (edge setting) | Medium | **Recommended** (Cloudflare, infra) |
| 5 | No enforced Content-Security-Policy | Medium | **Recommended** (report-only first; infra-coordinated) |
| 6 | Two orphaned ~1 MB PNGs shipped in `public/` | Low (deploy weight only) | **Recommended** (optional cleanup) |

Fonts, JavaScript bundles, and above-the-fold images were reviewed and found healthy; no risky refactoring was performed (per the efficiency constraint).

**Files changed (3):** `frontend/next.config.js`, `frontend/public/_headers` (new), `frontend/public/llms.txt`. No component, route, or dependency changes. JavaScript bundle sizes are unchanged (verified — see §3).

---

## 2. Performance baseline (measured)

### 2.1 Lab / synthetic — what could and could not be measured with free tools

- **PageSpeed Insights (PSI) v5 + CrUX:** Attempted via the Claude SEO plugin (`pagespeed_check.py`). The **keyless public PSI quota was exhausted** (`PSI rate limit exceeded`) for both mobile and desktop, and **CrUX field data requires a Google API key** (none configured; adding one / reading secrets is out of scope). No Lighthouse lab scores or CrUX field CWV were obtainable this session. **No scores are fabricated.** To obtain them, see §9 (run PSI/CrUX with a Google API key, or read field CWV from Search Console after deploy).
- **Route transfer sizes and First Load JS:** taken directly from the production `next build` output (real, deterministic) — see §3.
- **TTFB:** measured with `curl` against the live site from a single location (synthetic, one sample; includes network distance to Cloudflare and possible Worker cold start) — see §2.2.

### 2.2 TTFB (live, single-location curl, 1 sample each)

| URL | TTFB | Total | HTML size |
|-----|------|-------|-----------|
| `/` | 1.04 s | 1.07 s | 218 KB |
| `/conversion` | 1.68 s | 1.71 s | 152 KB |
| `/zipdrop-live` | 0.87 s | 0.88 s | 97 KB |

These are lab/synthetic single samples, not field data — treat them as rough indicators, not Core Web Vitals. They point to Worker/edge response time (and possibly cold starts) rather than to the client-render issues the other tasks target. Real-user TTFB/CWV should be read from CrUX/Search Console once field data accumulates.

### 2.3 Core Web Vitals (LCP / CLS / TBT / FCP)

Field CWV (CrUX) and PSI lab CWV were **not available** this session (§2.1). The architectural review below (§4–§6) identifies the render-path factors that drive these metrics; none of the usual red flags (lazy LCP image, render-blocking fonts/CSS, oversized hydration on content pages) were present.

---

## 3. JavaScript bundle analysis (measured, from `next build`)

First Load JS (representative routes; identical before and after Phase 3 — these changes touch no JS):

| Route | Type | First Load JS |
|-------|------|---------------|
| `/` (homepage) | Static | **180 kB** |
| `/blog` | Static | 117 kB |
| `/blog/[slug]` (+ all posts) | SSG | 120 kB |
| `/conversion`, `/pdf-tools`, `/image-tools` (category hubs) | Static | ~144–147 kB |
| `/zipdrop-live` | Static | 131 kB |
| `/editor` | Dynamic | ~335 kB (heaviest; editor libraries) |
| Shared by all pages | — | **104 kB** |

**Assessment:** Heavy libraries (TipTap/Yjs, `pdf-lib`, `pdf.js`, `html-docx`, `xlsx`, `docx`, `mammoth`) are **not** in the shared/common bundle — they load per-route or on demand (several are served as on-demand scripts from `public/`, e.g. `pdf-lib.min.js`, `pdf.worker.min.js`, `html-docx.js`). Content/SEO pages (home, category, blog, zipdrop-live) stay in the 117–180 kB range, which is reasonable for an App-Router site with analytics. The only heavy route is `/editor` (335 kB), which is an interactive tool where that weight is justified and is already code-split from the rest of the site.

**Decision:** No JS changes were made. The bundles are already route-split; further reduction would require refactoring the editor tooling, which risks tool responsiveness and is explicitly out of scope ("avoid unnecessary refactoring"). This is a deliberate no-op, not an oversight.

---

## 4. Images (reviewed — already healthy)

- **Above-the-fold images:** The navbar logo is the only guaranteed above-the-fold image. It is a **24 KB WebP** (`/branding/zipdrop-wordmark.webp`), rendered eagerly (plain `<img>`, no `loading="lazy"`). The editor landing hero uses an **SVG icon component**, not an image file. The homepage hero is **text/card based** (no `next/image` hero), so its LCP element is text — no lazy-loaded LCP image exists to fix.
- **`next/image` optimization is disabled in production** by design: Cloudflare builds set `images.unoptimized: true` (`frontend/next.config.js`), so Next does not resize/re-encode at the edge. This is an intentional OpenNext/Workers constraint; it means image wins come from shipping correctly-sized assets, not from the optimizer. Current shipped UI images are already small WebP (logo/wordmark 24 KB; icon 106 KB), so there is no LCP payload problem.
- **Orphaned heavy assets (optional cleanup, §8):** `public/zipdrop-secure-file-vault.png` (**1,114,450 B ≈ 1.09 MB**) and `public/branding/zipdrop-icon.png` (**1,076,399 B ≈ 1.05 MB**) are **not referenced anywhere in the code** (components use the `.webp` variants). They are never loaded by any page, so they do not affect performance, but they add ~2.1 MB to every deployment. Safe to delete or down-convert; left in place to respect "avoid unnecessary changes" unless you want the cleanup.

**Decision:** No image code changed. Above-the-fold loading is already correct.

---

## 5. Fonts & CSS (reviewed — already optimal)

- **Inter** is loaded via `next/font/google` in `frontend/app/layout.tsx` with `subsets: ["latin"]`, `display: "swap"`, `variable: "--font-inter"`, `preload: true`. This is the recommended setup: fonts are self-hosted from `/_next/static`, preloaded, non-render-blocking, and `next/font` injects size-adjusted fallback metrics that minimize font-swap layout shift (CLS). **No change needed.**
- No render-blocking external font `<link>` / CSS `@import` to third-party stylesheets was introduced. Global CSS is bundled by Next.

**Decision:** No font/CSS changes. Changing the already-optimal font setup would risk typography/branding for no gain.

---

## 6. Caching (fixed)

### 6.1 Problem (measured on live site)

```
GET /branding/zipdrop-wordmark.webp   → Cache-Control: public, max-age=0, must-revalidate   (CF-Cache-Status: HIT)
GET /_next/static/chunks/webpack-*.js → Cache-Control: public, max-age=0, must-revalidate   (CF-Cache-Status: MISS)
```

`/_next/static/*` files are **content-hashed** (the filename changes whenever the content changes), so they are safe to cache **immutably**. Serving them `max-age=0, must-revalidate` forces the browser to send a conditional request for every chunk on every navigation/repeat visit — wasted round-trips and slower repeat loads.

### 6.2 Fix

Two complementary, OpenNext/Workers-compatible mechanisms (belt-and-suspenders, because static assets on Cloudflare are served by **Workers Static Assets** via the `ASSETS` binding, which bypasses the Next server):

1. **`frontend/public/_headers`** (new) — honored by Cloudflare Workers Static Assets (and Pages).
2. **`frontend/next.config.js` `headers()`** — the same rules on the Next server path (and for Node/Vercel builds). On Cloudflare the `_headers` file is authoritative for asset responses.

Cache policy is **scoped to how each asset is versioned** (corrected in the pre-deploy review):

| Asset class | Versioning | `Cache-Control` |
|-------------|------------|-----------------|
| `/_next/static/*` | **Content-hashed** (filename changes with content) | `public, max-age=31536000, immutable` |
| `/fonts/*` | Unversioned, changes very rarely | `public, max-age=2592000, stale-while-revalidate=86400` |
| `/branding/*`, `/images/*`, logos, `og-image.png`, icons, `favicon.ico` | Unversioned (stable filenames) | `public, max-age=86400, stale-while-revalidate=604800` |
| `manifest.json` | Unversioned | `public, max-age=86400` |

**Why not immutable everywhere:** only content-hashed files can be `immutable` safely — their URL changes whenever the bytes change. Unversioned assets keep their filename when replaced, so they are deliberately kept revalidatable (a short fresh window + `stale-while-revalidate`), which still gives strong caching but lets a redesigned logo or refreshed OG image propagate within ~a day instead of being pinned for a year.

**Never cached:** No rule targets HTML pages, dynamic routes, `/collaboration*`, drafts, sharing/receiving, or API responses. Those continue to be served by the Worker/backend with their existing (non-public) cache semantics. HTML caching (`s-maxage` for statically-prerendered pages) was left untouched.

### 6.3 Verification

- **Local `next start` (Node path):** `/_next/static/chunks/webpack-*.js` now returns `Cache-Control: public, max-age=31536000, immutable`. ✔
- **OpenNext Cloudflare build:** `public/*` (incl. the new `_headers`) is copied verbatim into `.open-next/assets/`, and OpenNext generates no competing `_headers` — so Workers Static Assets will serve the new cache headers. `cf:build` completes successfully (§8). Final confirmation requires a deploy + live `curl` (see §9).

---

## 7. Security headers (added)

### 7.1 Problem

The live frontend returned **no** security headers (verified by `curl -I`): no `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, or `Permissions-Policy`.

### 7.2 Fix (conservative, compatibility-checked) — `frontend/next.config.js`

Applied to every route (`source: "/:path*"`):

| Header | Value | Rationale / compatibility |
|--------|-------|---------------------------|
| `X-Content-Type-Options` | `nosniff` | Prevents MIME sniffing. Only affects how the browser treats ZipDrop's own responses; external scripts (Turnstile, Google Drive) carry their own content types. |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Browser default, made explicit. Sends origin (not full path) cross-origin. |
| `Permissions-Policy` | `geolocation=(), microphone=(), payment=(), browsing-topics=()` | Disables only features ZipDrop does **not** use. Camera, clipboard, fullscreen, and display-capture are **left unrestricted** so file/tool flows and any capture features keep working. `browsing-topics=()` opts out of the Topics API. |
| `Strict-Transport-Security` | `max-age=31536000` | 1-year HTTPS enforcement for `www.getzipdrop.com`. **No `includeSubDomains`** (the `api.getzipdrop.com` subdomain is served separately by Nginx and manages its own policy) and **no `preload`** — deliberately conservative. |

**Verified on local `next start`:** all four headers present on `/`, `/zipdrop-live`, and `/collaboration` responses. ✔

### 7.3 Content-Security-Policy — recommended, NOT enforced

A CSP was intentionally **not** added as an enforcing header, because a wrong policy would silently break Turnstile, the Google Drive picker, WebSocket collaboration, Web Workers, and the editors. Recommended rollout: ship as **`Content-Security-Policy-Report-Only`** first, watch reports, then enforce. A starting allowlist reflecting ZipDrop's real dependencies:

```
default-src 'self';
script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com https://apis.google.com https://va.vercel-scripts.com;
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob: https:;
font-src 'self' data:;
connect-src 'self' https://api.getzipdrop.com wss://api.getzipdrop.com https://*.supabase.co https://challenges.cloudflare.com https://www.googleapis.com https://vitals.vercel-insights.com;
worker-src 'self' blob:;
frame-src https://challenges.cloudflare.com https://drive.google.com https://docs.google.com;
base-uri 'self';
object-src 'none';
frame-ancestors 'self';
```

> Notes: `'unsafe-eval'` is currently required by some PDF/WASM tooling; `'unsafe-inline'` in `script-src` can later be tightened with nonces/hashes. Validate against actual network calls before enforcing — this list is a starting point, not a drop-in. Because CSP interacts with edge config, coordinate the enforcing rollout with whoever manages Cloudflare.

---

## 8. Technical SEO (validated / fixed)

- **HTTPS enforcement:**
  - `getzipdrop.com` (apex) → `https://www.getzipdrop.com`: **308** ✔ (app-level redirect in `next.config.js`).
  - `https://getzipdrop.com` (non-www, HTTPS) → www: ✔.
  - Vercel/`workers.dev` preview hosts → canonical www host: ✔ (app-level).
  - **`http://www.getzipdrop.com` (insecure) is NOT redirected to HTTPS** (returned `200`). This is an **edge/infra setting**, not app-level — enable **Cloudflare → SSL/TLS → Edge Certificates → "Always Use HTTPS"** (and optionally Automatic HTTPS Rewrites). HSTS (§7) only protects clients after their first HTTPS visit, so the edge redirect is still needed. _(Infrastructure recommendation — not changed here per constraints.)_
- **`llms.txt` (fixed):** `frontend/public/llms.txt` had a second `#` H1 on line 2 (now a `>` summary blockquote immediately under a single `# ZipDrop` H1, per the llms.txt convention) and its page lists used bare URLs (now proper `[Name](url): description` Markdown links). Content re-verified for accuracy and a **ZipDrop Live** entry (feature + key page) was added. Served as `text/plain` with correct content. ✔
- **robots.txt:** intact and valid — allows crawl, disallows private paths (`/api/`, `/s/`, `/share/`, `/r/`, `/temp/`, `/receive`, `/download`), with explicit allow groups for Googlebot/Bingbot/OAI-SearchBot/PerplexityBot/Claude-SearchBot. ✔
- **sitemap.xml:** 147 URLs, includes `/zipdrop-live`, excludes private collaboration routes. ✔
- **Canonicals / metadata / robots meta (Phase 1/2 preserved):** spot-checked `/`, `/zipdrop-live`, `/conversion`, `/conversion/pdf-to-word`, `/pdf-tools`, `/blog`, `/about` — each has its self-referencing canonical, correct Phase-2 title, and `index, follow`. No regression from Phase 3. ✔

---

## 9. Validation performed

| Check | Result |
|-------|--------|
| TypeScript + production `next build` | **Success** (exit 0); 205 static pages generated |
| Route/bundle sizes vs. pre-Phase-3 | **Unchanged** (no JS touched) |
| OpenNext Cloudflare build (`npm run cf:build`) | **Success** (exit 0); `public/_headers` copied into `.open-next/assets/`; no competing `_headers` generated |
| Security headers on local `next start` | **Present** on all routes tested (`/`, `/zipdrop-live`, `/collaboration`) |
| `/_next/static` cache header on local `next start` | **`max-age=31536000, immutable`** (was `max-age=0`) |
| `llms.txt` served + format | **Correct** (single H1, blockquote summary, Markdown links) |
| Public SEO pages (titles/canonical/robots) | **Intact** (Phase 1/2 preserved) |
| robots.txt / sitemap.xml | **Valid** (147 URLs, `/zipdrop-live` present, private routes excluded) |
| Private route isolation | `/collaboration` returns 404 when collaboration disabled; security headers still applied; no private content in crawlable HTML |

### 9.1 Final pre-deploy release validation (collaboration flags ON)

Rebuilt and served with production collaboration flags (`NEXT_PUBLIC_COLLABORATION_ENABLED=true`, `NEXT_PUBLIC_COLLABORATION_SERVER_READABLE_ACKNOWLEDGED=true`, `NEXT_PUBLIC_API_URL=https://api.getzipdrop.com`):

| Check | Result |
|-------|--------|
| OpenNext production build (`cf:build`, corrected cache scope) | **PASS** (exit 0; `_headers` copied; `immutable` only on `/_next/static`) |
| `/zipdrop-live` returns 200 | **PASS** (+ self-canonical, `index,follow`) |
| Collaboration enabled: `/collaboration`, `/collaboration/<uuidv4>` → 200; `/collaboration/<non-uuid>` → 404 | **PASS** (UUIDv4 gate enforced) |
| Workspace route `/collaboration/<uuid>` caching | **PASS** — `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`; `noindex,nofollow`; no public canonical; no private data server-rendered (`WorkspaceClient` is `ssr:false`) |
| Authorization model | Workspace data is fetched client-side from `api.getzipdrop.com` over an authenticated bearer token / host-approval flow (`cache: "no-store"`, `credentials: "omit"`); the UUID only gates the route shell, it is **not** proof of authorization (backend enforces) |
| Cache scope — immutable only on content-hashed | **PASS** — `/_next/static` immutable; `/branding`,`/og-image`,`/images`,logos = `max-age=86400, stale-while-revalidate=604800`; `/fonts` = `max-age=2592000, swr`; HTML = `s-maxage` (shared-cache only, not immutable) |
| Security headers on all routes (incl. workspace) | **PASS** — nosniff, Referrer-Policy, Permissions-Policy, HSTS (`max-age=31536000`, no `preload`, no `includeSubDomains`) |
| HSTS correctness | **PASS** — 1-year, no preload, no unverified subdomain scope |
| SEO metadata / canonicals | **PASS** — `/`, `/zipdrop-live`, `/conversion/pdf-to-word` self-canonical + `index,follow`; Phase-2 titles intact |
| Sitemap / robots | **PASS** — 147 URLs, `/zipdrop-live` present, `/collaboration` excluded; robots disallows `/s/`, `/api/`, etc. |
| Functionality present & unblocked | **PASS (static)** — share/receive section, `/zipdrop-live` "Join with a code" CTA, `/editor` Google Drive refs, Turnstile (`TurnstileField.tsx`) all present; no CSP/Permissions-Policy blocks Drive, Turnstile, WebSockets, or editors (runtime of these needs the live backend — see gaps) |

**Not verifiable without a deploy / extra access (honest gaps):**
- Live Lighthouse lab scores and CrUX field CWV (PSI keyless quota exhausted; no Google API key). Recommended: run `pagespeed_check.py` with `GOOGLE_API_KEY`, or read field CWV from Search Console / CrUX post-deploy.
- Confirming the new cache/security headers on the **live** Cloudflare edge (requires deploy, then `curl -I`).
- Functional flows (sharing/receiving, conversions, compression, editors, collaborative editing, downloads) were confirmed to **build** and serve; full runtime testing needs the backend (`api.getzipdrop.com`) and a deploy, which are out of scope here.

---

## 10. Recommendations (not applied — your call)

**App-level (safe, could be a follow-up PR):**
1. Delete or down-convert the two orphaned ~1 MB PNGs (`public/zipdrop-secure-file-vault.png`, `public/branding/zipdrop-icon.png`) — ~2.1 MB off every deploy, zero render impact.
2. Roll out CSP as report-only (§7.3), monitor, then enforce.

**Infrastructure (Cloudflare dashboard — explicitly out of scope for this phase):**
3. Enable **"Always Use HTTPS"** so `http://` requests 301→`https://` at the edge (§8).
4. After deploy, verify edge cache headers and consider a Cloudflare cache rule if any asset path still shows `max-age=0`.

**Measurement:**
5. Add a Google API key to unlock PSI lab scores + CrUX field CWV; track LCP/CLS/INP from real users via Search Console.

---

## 11. Change manifest

| File | Change |
|------|--------|
| `frontend/next.config.js` | Added `headers()`: site-wide security headers (nosniff, Referrer-Policy, Permissions-Policy, HSTS). Cache rules scoped by versioning — `immutable` only for content-hashed `/_next/static`; unversioned fonts/brand/images/logos/og kept revalidatable with `stale-while-revalidate`. |
| `frontend/public/_headers` | **New.** Cloudflare Workers Static Assets cache rules — `immutable` for content-hashed `/_next/static` only; revalidatable caching for all unversioned assets. Authoritative asset-cache fix on Cloudflare. |
| `frontend/public/llms.txt` | Fixed duplicate H1 → summary blockquote; converted URL lists to Markdown links; added ZipDrop Live; re-verified facts. |

_No component, route, dependency, backend, or infrastructure files were modified. Nothing was committed, pushed, or deployed._
