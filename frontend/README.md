This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Cloudflare Workers

Use Node.js 22.13 or later and run these commands from this frontend directory. Build on Linux or WSL if native Windows packaging fails.

```bash
npm ci
npm run cf:build
npm run cf:dry-run
npm run cf:preview
```

Open the preview at [http://localhost:3000](http://localhost:3000). Use `localhost` for direct API calls because the backend already permits that origin. A `workers.dev` hostname needs its own API CORS allowance for interactive flows. The existing canonical `https://www.getzipdrop.com` origin is already allowed.

After the Cloudflare account and preview origin are ready, run `npx wrangler login` and `npm run cf:deploy`. The deploy script uses the most recent Cloudflare build. Wrangler has no production route or custom domain configured in this repository. The original Next.js scripts and Vercel project configuration are available for Vercel builds. Prerendered routes are backed by read-only Workers Static Assets, without a cache bucket.

| Area | Workers behavior |
| --- | --- |
| Share, receive, chunked uploads, downloads, compression and conversion tools | Browser calls go to the existing API. The Cloudflare build sets the API origin to `https://api.getzipdrop.com`. |
| `/api/convert/*` and `/api/send` | The seven legacy conversion endpoints and legacy file send return method-preserving redirects to the API on Cloudflare. The built-in tools submit to the API directly. |
| `/api/convert-pdf-to-docx` | Cloudflare redirects to the API implementation. The Vercel route still uses its existing server PDF.js converter. The editor sends PDFs to the API directly. |
| Editor file opening and edited-file resend | Stored files are fetched from their API or storage URL. The edited DOCX is rendered by the existing converter, then the browser uploads the result directly to the API. Legacy external storage URLs need CORS headers for the preview origin. |
| `/api/convert-to-docx`, `/api/convert-to-html`, `/api/share-edited` and `/api/proxy-file` | Existing compatibility handlers remain. DOCX generation and the older server-side conversion and proxy handlers are subject to Workers CPU, memory and request-body limits. The Cloudflare editor no longer uses the file proxy or the combined resend handler for its primary flow. |
| `/api/stats` | The Worker fetches the API with the existing timeout and no-store behavior. |
| WebAssembly and Node.js | File hashing and the PDF organize worker run in the browser. Server DOCX conversion uses Node.js compatibility. The browser PDF worker is served as a static asset. |
| Middleware, SEO and analytics | Next.js middleware and redirects stay in place. Canonicals, sitemap, robots and Google Analytics use the existing configuration. The Cloudflare build omits Vercel Analytics and Speed Insights and serves the original logo as a static asset. |
