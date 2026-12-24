# ZipDrop browser extension

Manifest V3 extension built with WXT, React and TypeScript.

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


## Share imports

Files, folders and URL imports work without Google configuration. URL imports use the existing ZipDrop public URL endpoint and its validation and 100 MiB limit. Remote imports use temporary browser storage when available and a bounded 100 MiB memory fallback.

Google Drive uses the web-hosted official Picker described below. Google Docs,
Sheets and Slides are exported as DOCX, XLSX and PPTX. No client secret is bundled.

For a stable unpacked extension ID, set `ZIPDROP_EXTENSION_PUBLIC_KEY` to its
public manifest key. The legacy Chrome identity configuration can be overridden
with `ZIPDROP_GOOGLE_DRIVE_EXTENSION_CLIENT_ID`. The Picker uses the website
OAuth client instead.

### Official Google Drive Picker

The extension opens the dedicated `/extension-drive-picker` page in a separate
window. Google Identity Services and the Picker SDK run on that website page,
never in the MV3 extension. The bridge requests `drive.file` and sends selected
IDs and a short-lived access token to the extension through Chrome's external
messaging API. The worker validates the exact origin, path, window and random
operation ID, fetches metadata and streams the selected files into the existing
share selection. Tokens are held in memory only.

Deploy the new frontend route before distributing this extension. The existing
`/api/config/google-drive` response must provide the website OAuth client ID,
browser API key and matching Cloud project number. In Google Cloud, enable the
Google Picker and Drive APIs, authorize `https://www.getzipdrop.com` as a
JavaScript origin for the web OAuth client, and restrict the browser key to
the documented website and Google Docs referrers. The OAuth consent screen
must allow the intended users. No client secret is needed.

The production web server's CSP must permit Google Identity and Picker scripts,
frames and connections required by Google's SDK. Check the effective response
headers before release. An upstream CSP cannot be relaxed by a page alone.
The extension's CSP remains unchanged. Folder navigation is supported; selecting
a folder for recursive import is not part of this Picker flow. With `drive.file`,
only explicitly selected files are available to the app.

Real authorization and file transfer require the deployed bridge and a Google
account with access. Test selection, cancellation, reconnection and sharing
before release. Existing website imports remain unchanged.
