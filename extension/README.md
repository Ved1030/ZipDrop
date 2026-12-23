# ZipDrop browser extension

Independent Manifest V3 extension built with WXT, React and TypeScript. No website or backend changes are required.

## Install locally

From this directory run:

```sh
npm ci
npm run typecheck
npm test
npm run lint
npm run build
```

Open Chrome or Edge extension management, enable Developer mode, choose **Load unpacked**, and select `.output/chrome-mv3`. Brave uses its extensions page. Browser policy may restrict extension installation.

For development use `npm run dev`. To package, run `npm run zip`, or archive the contents of `.output/chrome-mv3` with `manifest.json` at the root. The supplied `zipdrop-extension.zip` contains the production build.

## Architecture

`entrypoints/` contains the popup, side panel, service worker, optional hover script and offscreen processor. `lib/` contains the capability registry, API client, IndexedDB handoff, UI and archive processing. `public/` contains the existing ZipDrop brand assets.

The side panel supports file selection and drop, sharing, receiving server-stored files, conversion, compression and ZIP creation/extraction. Context menus open the side panel. Optional hover actions require website permission. The offscreen document owns active processing so closing the popup does not cancel it. Downloads use the browser download chooser for Save As.

See API_INTEGRATION.md for supported formats and limitations.

## Policy acceptance

The popup and side panel require separate acceptance of the Privacy Policy and Terms of Use before exposing the workspace. Context menu actions open onboarding when acceptance is missing, without handing off the file. The worker and offscreen processor check acceptance before starting jobs. Optional hover actions are shown only after acceptance.

`lib/policy.ts` records the last-updated dates from the repository policy pages as version identifiers. Review the live policies before release and bump the corresponding identifier when its policy changes. Existing installations will be asked to accept again. `chrome.storage.local` stores only the two acceptance flags, timestamp and identifiers. These records are not sent to ZipDrop.

The Explore section opens website pages in new tabs without passing selected files. Website editors remain website features.

