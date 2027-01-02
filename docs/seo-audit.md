# ZipDrop — Comprehensive SEO Audit

- **Site audited:** https://www.getzipdrop.com
- **Codebase:** `D:\Projects\ZipDrop` (Next.js App Router frontend in `frontend/`)
- **Date:** 2027-01-02
- **Method:** Claude SEO plugin v3.0.1 (by AgriciDaniel) bundled free tools + live `curl` probes, cross-referenced against the local source. Free tools only. No application code was changed.

> **How to read this:** Each finding carries a **Severity**, **Evidence** (what was observed), **Affected URLs**, **Source file(s)** responsible, a **Fix**, and a **Validation** step. Severity reflects SEO impact: **Critical** = blocks indexing/ranking of a feature; **High** = materially limits ranking or trust; **Medium** = meaningful optimisation; **Low** = polish/hygiene.

---

## 0. Methodology & data provenance (verified vs. estimated)

| Signal | Source | Status |
|---|---|---|
| On-page checks (title, meta, canonical, robots, OG, JSON-LD, headings, word count) | `page_checks.py` on 26 representative URLs | **Verified** (live fetch) |
| Site crawl (status codes, broken links, orphans, duplicates, inlinks, sitemap coverage) | `crawl_site.py`, 150 pages | **Verified** (live crawl) |
| Sitemap & robots reality | `sitemap_discovery.py --expand` | **Verified** |
| TLS, security headers, redirects | `transport_check.py` + direct `curl -I` | **Verified** |
| AI-agent / GEO readiness | `agentic_check.py` | **Verified** |
| Core Web Vitals (field + lab) | `pagespeed_check.py` | **NOT available** — Google PSI keyless quota was exhausted; CrUX needs a (free) API key that is not configured |
| Keyword search volumes, rankings, organic traffic | — | **NOT available** — Google Search Console / GA4 not connected; no paid keyword tool. **No volumes, rankings, or traffic numbers are invented in this report.** |
| Backlinks | `backlinks_auth.py` reports Tier 0 (Common Crawl only) | Not analysed in depth (out of the requested free scope) |

**What this means:** Everything in §1–§9 marked *Verified* was directly observed on the live site on the audit date. Keyword and competitor sections (§10–§11) are **strategic hypotheses** derived from the site's own tool inventory and observed SERP competitors — they are explicitly **not** measured demand. To obtain real demand/ranking/CWV data for free, connect Google Search Console and add a free Google API key (see §14).

---

## 1. Executive summary

ZipDrop has a **strong, mature technical SEO foundation** — noticeably better than typical tool sites. The crawl of 150 pages returned **100% HTTP 200, zero broken internal links, zero redirect chains, zero orphaned URLs, and no missing titles or descriptions**. Canonicals are self-referencing, structured data is rich and valid, Open Graph is complete site-wide, and server-rendered content is present without JavaScript (excellent for AI search).

The audit surfaced a **small number of real issues** rather than systemic problems:

| # | Issue | Severity | Area |
|---|---|---|---|
| C1 | **ZipDrop Live has no indexable page** — `/collaboration` is `noindex`, canonicalises to the homepage, is 8 words, and is absent from the sitemap | **Critical** | Indexing / Content / ZipDrop Live |
| H1 | `http://www.getzipdrop.com/` serves **HTTP 200 (HTTPS not enforced on www)** | **High** | Technical / HTTPS |
| H2 | **Weak blog internal linking** — articles have ~1 inbound internal link each | **High** | Internal linking |
| H3 | **Latent canonical trap** — root layout defaults `canonical` to the homepage for any page that doesn't set its own | **High** | Canonical |
| M1 | Title length: 3 pages >60 chars, 2 pages <30 chars | Medium | Titles |
| M2 | Meta descriptions >160 chars on 3 pages | Medium | Meta descriptions |
| M3 | HSTS header not sent on the frontend | Medium | Technical / security |
| M4 | Category pages **lazy-load the first in-content image** (LCP risk) | Medium | Performance |
| M5 | Query-parameter URLs create **duplicate titles/H1s** and burn crawl budget | Medium | Duplicate content |
| M6 | Thin pages: `/contact`, `/feedback` | Medium | Content |
| M7 | `llms.txt` is malformed (no Markdown links) | Medium | AI search (GEO) |
| M8 | Sitemap lacks `lastmod` on tool/category pages | Medium | Sitemap |
| L1 | 6× heading-level skips on tool pages | Low | Headings |
| L2 | `<head>` has >60 direct children (wide DOM) | Low | Technical |
| L3 | Dead homepage-title code in `layout.tsx` | Low | Hygiene |
| L4 | Frontend missing CSP / X-Frame-Options / nosniff / Referrer-Policy / Permissions-Policy | Low | Security hardening |
| L5 | Target-size compression pages are programmatic near-duplicates | Low | Duplicate content |

**CWV could not be measured** (see §8). **Top 3 priorities:** (1) make ZipDrop Live indexable, (2) enforce HTTPS + add security headers to the frontend, (3) build internal links into the blog.

---

## 2. Technical SEO & crawlability — *Verified*

**Status: Strong.** `crawl_site.py` crawled 150 pages (hit the crawl cap; the site has ~146 sitemap URLs plus query-param variants):

- `status_counts`: **{ "200": 150 }** — every crawled page returns 200.
- `broken_internal_links`: **0**; `redirect_chains`: **0**; `orphan_urls`: **0**; `missing_titles`/`missing_descriptions`: **0**; `ai_directive_pages`: **0**.
- `robots.txt`: reachable (200), well-formed.
- Main navigation pages each receive **146 internal inlinks** (linked from header/footer on every page) — strong equity distribution to top-level pages.

**Minor:** `uncrawled_sitemap_urls` listed 4 utility-tool pages (`/utility-tools/metadata`, `/utility-tools/password-generator`, `/utility-tools/url-decode`, `/utility-tools/url-encode`). This is an artefact of the 150-page crawl cap being consumed by query-param duplicates (see M5), **not** a confirmed orphan (`orphan_urls: 0`). Validate they are linked from `/utility-tools`.

**Validation:** `claude-seo run crawl_site.py https://www.getzipdrop.com --max-pages 200 --json`

---

## 3. Google indexing readiness — *Verified*

**Status: Strong**, with one critical exception (C1).

- Every indexable page sampled returns `meta robots: index, follow` with `googlebot: index, follow, max-image-preview:large, max-snippet:-1` — configured in `frontend/app/layout.tsx:71-81`.
- Self-referencing canonicals on all content pages (§5).
- Sitemap declared in `robots.txt` and valid (§4).
- No accidental `noindex` anywhere except `/collaboration` (intended for the join gate, but it leaves the feature with no indexable page — **C1**).

**Cannot verify actual index coverage** without Google Search Console (not connected). Recommend checking GSC → Pages (Indexing) and URL Inspection after the fixes below.

---

## 4. Sitemap & robots.txt — *Verified*

**robots.txt** (`frontend/app/robots.ts`) — well designed:
- Disallows private/transient paths (`/api/`, `/s/`, `/share/`, `/r/`, `/temp/`, `/receive`, `/download`).
- Explicitly allows search **and AI** crawlers (`Googlebot`, `Bingbot`, `OAI-SearchBot`, `PerplexityBot`, `Claude-SearchBot`).
- Disallows `Google-Extended` (opts out of Google AI *training* while staying in AI *search*) — a deliberate, reasonable stance.
- Points to `https://www.getzipdrop.com/sitemap.xml`.

**sitemap.xml** (`frontend/app/sitemap.ts`) — single valid `urlset`, **146 URLs**, 0 duplicates, 0 invalid locs, 0 cross-host URLs.

**Issues:**
- **M8 — `lastmod` coverage:** Only 25 of 146 URLs have `lastmod` (the blog posts). Tool/category pages have none. *Fix:* add a `lastModified` to the static entries in `frontend/app/sitemap.ts` (e.g., a release date constant), updated on meaningful changes. Low weight but a cheap freshness signal.
- **C1 tie-in — `/collaboration` is not in the sitemap.** See §7 / C1. Source: `frontend/app/sitemap.ts` (`mainPaths`, lines 10-25).

**Validation:** `claude-seo run sitemap_discovery.py https://www.getzipdrop.com --expand --json`

---

## 5. Canonical URLs — *Verified*

**Status: Correct on all content pages, with one latent design risk.**

- The `toolMetadata()` helper (`frontend/lib/seo.ts:19-46`) sets `alternates.canonical` to the clean, trailing-slash-stripped URL for every tool/category page. All 20+ content URLs sampled reported `canonical_status: self`. ✅
- Trailing-slash and non-www requests 308-redirect to the canonical form (§6). ✅

**H3 — Latent canonical trap (High):**
The root layout sets a **static default** `alternates.canonical: \`${SITE_URL}/\`` (`frontend/app/layout.tsx:120-122`). In the Next.js App Router, any route that exports its own `metadata` **without** an `alternates.canonical` inherits this — i.e., it silently canonicalises to the **homepage**.
- **Proven live** on `/collaboration`: it sets `metadata` (title + robots) but no canonical, so its canonical resolved to `https://www.getzipdrop.com` (the homepage) — `page_checks` flagged `canonical-points-elsewhere` (High).
- **Evidence (source):** `frontend/app/collaboration/page.tsx:5` sets no `alternates`; `frontend/app/layout.tsx:120-122` supplies the homepage default.
- **Risk:** every future bespoke page that forgets its own canonical will leak to the homepage.
- **Fix:** Either (a) remove the static homepage canonical from the root layout and require each page/helper to set its own (the `toolMetadata` pages already do), or (b) keep a root `generateMetadata` that derives canonical from the current path. Ensure `/collaboration` (and any non-`toolMetadata` page) sets `alternates.canonical` to its own URL.
- **Validation:** `view-source` → `<link rel="canonical">`, or `claude-seo run page_checks.py --url <page> --json` → `facts.canonical`.

---

## 6. Redirects & HTTPS — *Verified by curl*

| Request | Result | Verdict |
|---|---|---|
| `http://getzipdrop.com/` | 308 → `https://www.getzipdrop.com/` | ✅ |
| `https://getzipdrop.com/` | 308 → `https://www.getzipdrop.com/` | ✅ non-www→www |
| `https://www.getzipdrop.com/pdf-tools/` | 308 → `/pdf-tools` | ✅ trailing slash stripped |
| **`http://www.getzipdrop.com/`** | **HTTP 200 (served over plaintext HTTP)** | ❌ **H1** |

**H1 — HTTPS not enforced on the `www` host (High):**
The apex redirects to HTTPS, but `http://www.getzipdrop.com/` returns **200 over HTTP** instead of redirecting to HTTPS. This creates an http/https duplicate of every page and blocks HSTS preload.
- **Root cause:** Cloudflare "Always Use HTTPS" is not applied to the `www` host (frontend is Cloudflare-served; `nginx-zipdrop.conf` only governs `api.getzipdrop.com`).
- **Fix (Cloudflare — owner action; out of this audit's change scope per your constraints):** enable **Always Use HTTPS**, then add HSTS (see H2/M3).
- **Validation:** `curl -I http://www.getzipdrop.com/` should return `301/308` with `Location: https://…`.

The non-www→www and trailing-slash redirects are defined in `frontend/next.config.js:8-102` and confirmed live.

---

## 7. ZipDrop Live (collaborative editing) — *Verified* — **C1 (Critical)**

This is the single most impactful finding.

**Evidence (`page_checks` on `/collaboration`):**
- `meta robots: noindex, nofollow` → **Critical `noindex`**
- `canonical = https://www.getzipdrop.com` (the homepage) → **High `canonical-points-elsewhere`**
- `title = "Join Collaboration"` (28 chars) → short; `word_count = 8` → thin
- **Absent from `sitemap.xml`.**

**Source:** `frontend/app/collaboration/page.tsx:5`
```ts
export const metadata = { title: "Join Collaboration", robots: { index: false, follow: false } };
```
The page renders `<CollaborationEntry/>` — a client-side "join a session" gate. Making the *session* routes (`/collaboration/[id]`) non-indexable is correct. But because the **only** collaboration route is this noindex gate, the ZipDrop Live feature — real-time collaborative document editing, a genuine differentiator — **cannot rank for anything**.

**Fix:**
1. Create an **indexable marketing landing page** for collaborative editing: server-rendered copy (what it is, how the 4-character code works, privacy model, use cases), a single clear H1, FAQ, and `SoftwareApplication` JSON-LD via `frontend/lib/seo.ts`.
2. Make that page `index: true` with a self-referencing `alternates.canonical`; keep the interactive join gate `noindex` (either below the marketing content or on a sub-path).
3. Add the landing URL to `frontend/app/sitemap.ts`.

**Validation:** after deploy, `claude-seo run page_checks.py --url https://www.getzipdrop.com/collaboration --json` → expect `index, follow`, self canonical, 300+ words; confirm it appears in `sitemap.xml`.

---

## 8. Core Web Vitals, performance & mobile — *Partially available*

**CWV were NOT measured.** `pagespeed_check.py` returned `PSI rate limit exceeded` for both mobile and desktop (keyless public quota), and CrUX field data requires a Google API key that is not configured. **No CWV numbers are invented here.**

**Lab / architectural signals that *were* observed (not a substitute for measured CWV):**
- Next.js App Router **SSR** (content present without JS — verified by `agentic_check`).
- Inter font **self-hosted**, `display: swap`, `preload: true` (`frontend/app/layout.tsx:25-30`) — good for FCP/CLS.
- Homepage HTML ≈ **218 KB**, DOM **1,718 nodes / depth 16 / max 62 children** — within Lighthouse guidance (one Low "wide DOM node" on `<head>`).
- Cloudflare CDN; immutable cache headers on logo assets (`frontend/next.config.js:105-116`).

**M4 — Lazy-loaded LCP image on category pages (Medium):** `page_checks` flagged `first-image-lazy-loaded` on `/conversion` and `/compression`. If that first in-content image is the LCP element, lazy-loading delays it.
- *Fix:* mark the first/hero image with `priority` (next/image) or `loading="eager"` + `fetchpriority="high"`, and set explicit width/height. The category pages render the image via a shared component (not inline in `app/conversion/page.tsx`), so locate the hero/first card image in the category layout/components and confirm before editing.

**Mobile — Verified OK:** `<meta viewport>` present (`width=device-width, initialScale=1, maximumScale=5` — zoom allowed, good for a11y), responsive layout, mobile crawler allowed in robots. No mobile-specific blockers found.

**How to get real CWV for free (§14):** run https://pagespeed.web.dev manually per URL, **or** add a free `GOOGLE_API_KEY` and re-run `pagespeed_check.py`, **or** connect GSC for the CrUX-backed Core Web Vitals report.

---

## 9. Titles, meta descriptions, headings, OG & structured data — *Verified*

### 9a. Titles (M1)
| URL | Title | Len | Issue | Source |
|---|---|---|---|---|
| `/contact` | Contact ZipDrop – Support, Feedback and Privacy Requests \| ZipDrop | 66 | Too long + "ZipDrop" twice | `frontend/app/contact/page.tsx:8` |
| `/blog` | ZipDrop Guides & Resources – File Sharing, PDF & Image Help \| ZipDrop | 69 | Too long | `frontend/app/blog/page.tsx` (metadata) |
| `/pdf-tools` | Free Online PDF Tools – Edit, Merge, Split & Compress \| ZipDrop | 63 | Slightly long | `frontend/data/categoryContent.ts` (via `lib/categoryMetadata.ts`) |
| `/privacy-policy` | Privacy Policy \| ZipDrop | 24 | Too short | `frontend/app/privacy-policy/layout.tsx` |
| `/blog/free-file-transfer-online` | Free File Transfer Online | 25 | Too short (no brand/qualifier) | blog post metadata (`frontend/data/blogPosts.ts` / article) |

*Fix:* keep titles 30–60 chars and avoid repeating the brand (the `%s | ZipDrop` template in `layout.tsx:36-38` already appends it — pages using the template should not also include "| ZipDrop"). E.g., contact → `Contact ZipDrop – Support & Feedback`.

### 9b. Meta descriptions (M2) — >160 chars (truncation risk)
`/about` (162), `/privacy-policy` (162), `/pdf-editor` (161). Sources: `frontend/app/about/page.tsx`, `frontend/app/privacy-policy/layout.tsx`, `frontend/lib/editorLandingMetadata.ts`. *Fix:* trim to ≤160.

### 9c. Headings (L1)
Single H1 on every page ✅. 6 tool pages show one `heading-level-skip` (e.g., H1→H3). Source: the shared tool content component (`frontend/components/seo/ToolSeoContent.tsx` / `components/tool/ToolPageHost.tsx`). *Fix:* ensure sequential levels (H1→H2→H3). Low impact.

### 9d. Open Graph / Twitter (✅ strong)
Complete across the site: `og:title`, `og:description`, `og:url`, `og:site_name`, `og:type`, `og:image` (absolute `https://www.getzipdrop.com/og-image.png`, 1200×630, alt). Defined in `frontend/app/layout.tsx:95-117` and per-page via `toolMetadata` (`frontend/lib/seo.ts:30-44`). `frontend/public/og-image.png` exists. *Optional:* add `og:image:alt`/Twitter alt per page for relevance.

### 9e. Structured data / JSON-LD (✅ strong)
- Homepage: 5 valid JSON-LD blocks; content pages: 3–5 — **0 invalid** everywhere.
- Organization + WebSite graph in `frontend/app/layout.tsx:144-238` (with `@id` linking, founders, `knowsAbout`).
- Helpers in `frontend/lib/seo.ts`: `softwareApplicationJsonLd`, `faqPageJsonLd`, `howToJsonLd`, `breadcrumbJsonLd`, `webPageJsonLd`, `itemListJsonLd`.
- **Note (not an error):** Google retired FAQ rich results for most sites (May 2026). Existing `FAQPage` is fine to keep but should not be expected to produce a SERP feature; prefer `QAPage` only for genuine user Q&A. Don't add new `FAQPage` for SERP benefit, and never use `HowTo` for SERP features (deprecated) — the `howToJsonLd` helper is harmless but won't yield rich results.
- *Validation:* Google Rich Results Test / Schema.org validator on a few URLs.

---

## 10. Content quality, search intent & keyword opportunities — *Strategic (not measured)*

> **No search volumes, difficulty, or rankings are stated** — GSC/paid tools are not connected. The items below are prioritisation hypotheses from the site's own inventory and the observed SERP (§11). Validate against GSC before investing.

**Content strengths (verified):** tool/category pages carry genuine depth (380–770 words with intros, how-to and FAQ sections); legal/help pages are thorough (1,200–1,730 words). Descriptions are intent-matched. This is well above typical "tool page" thinness.

**M6 — Thin pages:** `/contact` (157 words) and `/feedback` (77 words) fall under the 200-word heuristic. These are utility/form pages — low urgency — but `/feedback` could add a short intro. No ranking rule is broken.

**Keyword opportunity themes (hypotheses):**
1. **Target-size compression long-tail (existing strength):** ZipDrop already ships `/compress-pdf-under-{50,100,200,500}kb` and `/compress-image-to-{50,100,200}kb`. These are specific, lower-competition intents competitors under-serve. Consider expanding only where GSC shows real demand (avoid index bloat — see L5).
2. **"No sign-up / no upload / in-browser / private" angle:** a real differentiator that appears in queries ("no signup", "without login"). Lean into it in titles/H1s and a dedicated comparison page.
3. **ZipDrop Live (currently invisible — blocked by C1):** e.g., "collaborative document editor online free", "edit documents together online no login", "real-time collaboration free" — only viable after an indexable landing page exists.
4. **Alternative/comparison intent (existing strength):** the blog already targets "airdrop/snapdrop/wetransfer alternative", "online clipboard", "transfer files phone to pc" — strong. The gap is *interlinking* (H2), not coverage.
5. **Converter long-tail (existing strength):** 26 conversion pages already cover the matrix; ensure each has unique, intent-specific copy + FAQ rather than a shared template.

---

## 11. Competitor analysis — *Verified competitor set (free web search); positioning is analysis*

ZipDrop competes in **two** arenas:

**A. Browser file transfer (by code / P2P):** [ShareDrop](https://sharedrop.io/), PairDrop, Snapdrop, [FilePlease](https://alternativeto.net/software/fileplease/about/), [SpeedyShare](https://alternativeto.net/software/speedyshare-app/about), [Opera Flow](https://opera.com/features/flow), [WeTransfer](https://wetransfer.com/resources/mobile-file-transfer/send-files-from-phone), [Filemail](https://filemail.com/content/blog/how-to-transfer-files-from-phone-to-computer). *ZipDrop's edge:* 4-character code + WebRTC + no account + bundled editing/conversion tools in one place.

**B. PDF / image / convert / compress tools:** [Smallpdf](https://smallpdf.com/pdf-compressor), iLovePDF, [Adobe Acrobat online](https://www.adobe.com/in/acrobat/roc/blog/how-to-compress-merge-convert-pdf-free), [FreeConvert](https://www.freeconvert.com/compress-pdf/download), [PDF24 / PDF Candy](https://www.softwaretestinghelp.com/?p=139119), [PDF2Go](https://pdf2go.com/), [PDFgear](https://www.pdfgear.com/online-tools/). These are high-authority incumbents.

**Implication:** Head terms ("compress pdf", "pdf to word") are dominated by very strong domains. ZipDrop's realistic, defensible wins are **(1) specific long-tail** (target-size compression, niche conversions), **(2) the no-signup / in-browser-privacy positioning**, and **(3) its unique "share + edit + convert + collaborate in one browser tab" story** — which no single competitor above offers end-to-end. The blog's alternative/comparison content already attacks arena A well; the tools in arena B should compete on privacy + no-signup + bundling rather than authority.

*(Sources above are vendor/listing pages from a live web search and describe their own tools; treat feature/limit claims as vendor statements, not verified facts.)*

---

## 12. AI search visibility (GEO / AEO) — *Verified*

`agentic_check.py` results:
- ✅ **P0 Primary content present without JavaScript** — the biggest GEO win; AI crawlers get real content.
- ✅ **P0 robots.txt reachable + deliberate AI user-agent groups.**
- ✅ P1 user-triggered agents handled; unknown URLs correctly report missing content (good 404 behaviour).
- ℹ️ Content-Signal preference declared; a Markdown version signal present.
- ❌ **M7 — `llms.txt` malformed:** present at `frontend/public/llms.txt` but contains **no Markdown links** (69 format notes vs the llmstxt.org proposal). *Context:* Google Search ignores `llms.txt`, so this is low-weight, but some AI tools read it. *Fix:* reformat as proper Markdown with `- [Title](url): description` link lines, or remove it. Validation: `claude-seo run agentic_check.py https://www.getzipdrop.com --json`.
- WebMCP / API Catalog / A2A / UCP: not present (N/A for this site type; ignore unless you later expose agent-callable tools).

**Overall GEO posture is good** because of SSR + AI-crawler allowances. Passage-level citability is aided by the FAQ/how-to sections already on tool pages.

---

## 13. Duplicate content & broken links — *Verified*

- **Broken links:** none (`broken_internal_links: 0`, all 150 pages 200). ✅
- **M5 — Query-parameter duplicates:** the crawl found duplicate **titles/H1s/descriptions** across query-param variants:
  - `/conversion` vs `/conversion?category=document-tools|image-tools|pdf-tools`
  - `/image-tools/editor` vs `?tool=crop|resize`
  - `/editor?type=pdf|word` (also flagged **thin**, <300 words)
  These share a self-canonical to the clean URL (so Google should consolidate), but they **waste crawl budget** (they pushed the crawl past its cap before reaching 4 sitemap URLs) and create duplicate on-page signals. *Fix:* keep canonicals as-is; additionally avoid emitting crawlable `?category=`/`?tool=` links (use client-side state) or add them to a crawl-hint. Source: category filter links in `frontend/app/conversion/page.tsx` and the image-editor/editor components.
- **L5 — Target-size compression cluster:** `/compress-pdf-under-*` and `/compress-image-to-*` are programmatic and structurally similar (each ~650 words, distinct H1/title — **not** thin). *Fix:* ensure each page's intro paragraph and FAQ are genuinely unique to the size/use case to avoid doorway-page patterns; cap expansion to sizes with real demand.

**H2 — Internal linking (High):** `crawl_site` `least_linked_pages` shows **blog articles with only 1 internal inlink each** (e.g., `/blog/airdrop-alternative`, `/blog/best-file-sharing-website`). Main nav pages get 146 inlinks, but the blog is a near-island.
- *Fix:* add (a) a **related-posts** block to each article, (b) **tool ↔ guide** cross-links (e.g., `/compression/pdf` ↔ `/blog/compress-pdf-without-losing-quality`; `/pdf/merge` ↔ `/blog/merge-multiple-pdf-files`), and (c) contextual in-body links between related articles. Source: `frontend/components/BlogArticle.tsx` / `BlogArticleShared.tsx`, article data in `frontend/data/blogPosts.ts`.
- *Validation:* re-crawl and confirm `least_linked_pages` inlinks rise above 1–2.

---

## 14. What couldn't be measured (and how to enable it, free)

| Capability | Why blocked | Free enablement |
|---|---|---|
| Core Web Vitals (lab) | PSI keyless quota exhausted | Add a free `GOOGLE_API_KEY`, then `claude-seo run pagespeed_check.py <url>`; or run pagespeed.web.dev manually |
| CWV field data (CrUX) | No API key | Same `GOOGLE_API_KEY` enables CrUX |
| Real keyword queries, CTR, positions, index coverage | GSC not connected | Connect Google Search Console (free); then URL Inspection + Search Analytics |
| Organic traffic / landing value | GA4 not connected | Connect GA4 (free) |
| Registered backlink data | No Bing key | Free Bing Webmaster Tools API key |

---

## 15. Prioritised implementation plan

> Ordered by impact/effort. **No code was changed in this audit.** Each item names the source file(s) and a validation step. Cloudflare items are owner actions (outside the repo and excluded from change scope).

### Phase 1 — Critical / High (do first)
1. **[C1] Make ZipDrop Live indexable.** Build a server-rendered `/collaboration` marketing landing page (or a new route) with unique copy, single H1, FAQ, `SoftwareApplication` JSON-LD; `index:true` + self canonical; keep the join gate `noindex`. Add to the sitemap.
   - Files: `frontend/app/collaboration/page.tsx`, `frontend/app/sitemap.ts`, `frontend/lib/seo.ts`.
   - Validate: `page_checks` shows index/follow + self canonical + 300+ words; URL in `sitemap.xml`.
2. **[H3] Close the canonical trap.** Remove/rework the static homepage canonical in the root layout so pages don't inherit it; ensure every non-`toolMetadata` page sets its own canonical.
   - File: `frontend/app/layout.tsx:120-122` (+ audit bespoke pages).
   - Validate: `page_checks` canonical = self on every indexable page.
3. **[H1/M3] Enforce HTTPS + HSTS on the frontend (Cloudflare — owner action).** Enable "Always Use HTTPS" for `www`; add `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`.
   - Validate: `curl -I http://www.getzipdrop.com/` → 308 to HTTPS; HSTS header present.
4. **[H2] Build blog internal linking.** Related-posts block + tool↔guide cross-links + in-body links.
   - Files: `frontend/components/BlogArticle.tsx`, `BlogArticleShared.tsx`, `frontend/data/blogPosts.ts`.
   - Validate: re-crawl; article inlinks > 1–2.

### Phase 2 — Medium
5. **[L4/H2-security] Frontend security headers.** Add `frontend/public/_headers` (Cloudflare Pages) mirroring the good set already in `nginx-zipdrop.conf:71-81` (CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy). *(These are security-leaning; SEO impact is indirect via trust/HSTS.)*
6. **[M1/M2] Title & description lengths.** Fix the 5 titles and 3 descriptions in §9a/§9b (`data/categoryContent.ts`, `app/contact/page.tsx`, `app/blog/page.tsx`, `app/privacy-policy/layout.tsx`, `lib/editorLandingMetadata.ts`, blog data).
7. **[M4] Category LCP image.** Give the first in-content/hero image on `/conversion` & `/compression` `priority`/eager + explicit dimensions (confirm the component first).
8. **[M5] Query-param duplicates.** Stop emitting crawlable `?category=`/`?tool=`/`?type=` links; canonicals already consolidate. Flesh out or noindex the thin `/editor?type=…` variants.

### Phase 3 — Low / hygiene
9. **[M7]** Reformat or remove `frontend/public/llms.txt` (proper Markdown links).
10. **[M8]** Add `lastModified` to static entries in `frontend/app/sitemap.ts`.
11. **[L1]** Fix heading-level skips in the shared tool content component.
12. **[L3]** Remove the dead homepage-title reassignment in `frontend/app/layout.tsx:126-129` (overridden by `frontend/app/page.tsx:18-34`).
13. **[M6/L5]** Add a short intro to `/feedback`; ensure target-size pages have unique copy.

### Phase 4 — Measurement & growth (unblocks real data)
14. Connect **Google Search Console** + add a free **Google API key**; re-run CWV; pull real query/keyword data; then pursue the §10 opportunities and the new ZipDrop Live content with evidence.

---

## 16. Validation command reference (free)

```
# On-page (title/meta/canonical/robots/OG/JSON-LD/headings/words)
claude-seo run page_checks.py --url https://www.getzipdrop.com/<path> --json
# Full crawl (status/broken/orphan/duplicates/inlinks/sitemap coverage)
claude-seo run crawl_site.py https://www.getzipdrop.com --max-pages 200 --json
# Sitemap & robots reality
claude-seo run sitemap_discovery.py https://www.getzipdrop.com --expand --json
# TLS/headers/redirects
claude-seo run transport_check.py https://www.getzipdrop.com
# AI-agent / GEO readiness
claude-seo run agentic_check.py https://www.getzipdrop.com --json
# Redirects by hand
curl -I http://www.getzipdrop.com/
# Core Web Vitals (needs a free GOOGLE_API_KEY) or use https://pagespeed.web.dev
claude-seo run pagespeed_check.py https://www.getzipdrop.com/ --strategy both --json
```

*(`claude-seo` = `"${CLAUDE_PLUGIN_ROOT}/scripts/claude-seo"`, or invoke `/seo` inside Claude Code.)*

---

*Prepared with the Claude SEO plugin v3.0.1. Verified findings reflect the live site on 2027-01-02; keyword/competitor sections are strategic analysis, not measured demand. No application code, infrastructure, or deployment was changed.*
