# Share imports

## Google Drive configuration

The browser integration uses Google Picker, Google Drive API v3 and Google Identity Services. The public Picker values are managed centrally by the backend and exposed only through `GET /api/config/google-drive`:

| Variable | Value |
| --- | --- |
| `GOOGLE_DRIVE_CLIENT_ID` | OAuth 2.0 client ID for a **Web application** (not a client secret). |
| `GOOGLE_DRIVE_API_KEY` | Browser API key restricted to the production/development origins and Google Picker/Drive APIs. |
| `GOOGLE_DRIVE_PROJECT_NUMBER` | Numeric Google Cloud **project number**, used as Picker's application ID. |

No client secret is needed or should be placed in the frontend. Empty values intentionally show an inline “Google Drive is not configured yet” message rather than bypassing the check.

### Google Cloud Console steps

1. Create or select a Google Cloud project and note its numeric project number.
2. Enable **Google Drive API** and **Google Picker API** under APIs & Services → Library.
3. Configure the OAuth consent screen. Choose the appropriate audience, add the app name/support email, and add test users while the app is in testing.
4. Create **Credentials → OAuth client ID → Web application**. Add every real JavaScript origin, including `http://localhost:3000` and `https://www.getzipdrop.com` (and any separately used preview origin). Do not add paths or trailing route names.
5. Create an API key. Restrict it to the same HTTP referrers/origins and to the APIs used by Picker/Drive. Never commit the key without those restrictions.
6. Put the three values in `backend/.env` for local development or in the backend runtime environment used by the API deployment. The backend endpoint returns only these four fields: `enabled`, `clientId`, `apiKey`, and `projectNumber`. It never returns the environment object or a client secret.
7. For Cloudflare/OpenNext, configure the values in the API backend environment (not the frontend build and not `wrangler.jsonc` runtime vars for the already-built Next.js client). The browser fetches the public configuration from the API at runtime.
8. Before production use, complete Google's OAuth verification requirements if the requested scopes, audience, or user volume require verification. Testing-mode users must be explicitly listed in the consent-screen configuration.

The implementation requests the minimum `https://www.googleapis.com/auth/drive.file` scope. It keeps the access token in memory and does not create a ZipDrop account. Folder traversal can only read items Google authorizes for the app; if a folder cannot be read, select its files directly. A broader Drive scope would require additional review/verification and is intentionally not requested.

The frontend no longer reads Google configuration from `NEXT_PUBLIC_*` variables. Keep the three `GOOGLE_DRIVE_*` values in the backend environment only.

URL imports stream through the backend, with public IPv4 validation, pinned DNS, redirect checks, timeouts, concurrency and per-IP request limits. URL imports are limited to 100 MiB per file. Google Drive imports are limited to 1,000,000,000 bytes per file and stream to browser temporary storage when available; browsers without that storage support safely reject Drive downloads above the 100 MiB memory fallback. IPv6-only hosts and authenticated links are unsupported. Drive exports use DOCX, XLSX and PPTX where available and are subject to Google export limits. No share code is created until Upload & Share is pressed.

For production, apply additional edge abuse protection and outbound firewall restrictions. The in-process limits reset on restart and are not shared across instances.
