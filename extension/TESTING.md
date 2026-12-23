# Testing

Run `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` from extension/.

Unit tests use mocked HTTP responses and cover file detection, limits, capability matching, code and filename validation and API error handling. Do not stress test the production service.

For manual browser checks, load `.output/chrome-mv3` unpacked in Chrome, Edge or Brave. Check popup, side panel, local file selection, conversion choices, cancellation, context menu, optional site permission and hover keyboard dismissal. Verify a small share and receive only with explicit authorization. Test different side panel widths and restricted pages. No production API calls are made by the automated unit tests.

For automated browser integration checks, install Playwright Chromium with
`npx playwright install chromium`, set `ZIPDROP_TEST_BUILD=1`, and run
`npm run build`. Then run `node scripts/browser-test.mjs`. The test starts a
localhost mock API and loads the extension in a temporary browser profile.
Set `CHROME_PATH` to an installed Edge executable to test Edge. Rebuild without
`ZIPDROP_TEST_BUILD` before packaging. Do not distribute the test build.

Build a ZIP using `npm run zip`, or archive the contents of
`.output/chrome-mv3` as `zipdrop-extension.zip`. The archive must contain
manifest.json at the root. Browser tests use mocked API responses; they do not
verify production API connectivity or actual file conversions.

