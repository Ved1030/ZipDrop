# Privacy

Files are processed locally for ZIP operations. Conversion, compression and sharing explicitly upload the chosen file to the existing ZipDrop API. Server-stored shares use the website's expiry and cleanup behavior. See https://www.getzipdrop.com/privacy-policy.

The extension requests downloads, storage, context menus, scripting, activeTab, sidePanel, offscreen and access to the ZipDrop API. Website access is optional for hover actions or importing a user-selected link. Hover detection runs locally and does not send browsing history or page content to ZipDrop. Disable hover in extension settings and revoke permissions in browser settings.

Temporary file handoffs and results are held in extension IndexedDB. Input operation copies are removed after processing. Generated outputs remain until reset or browser extension data is cleared. Browser downloads remain under the user's control. No credentials or API secrets are bundled.

## Policy review

The repository's Privacy Policy describes server uploads, local processing, retention and sharing expiry. The extension also uses extension-local IndexedDB for handoffs and results, optional website permissions for linked files and hover actions, and local storage for acceptance and the hover preference. The website policy does not explicitly describe these extension-specific stores or optional browsing permissions. Review whether an extension-specific disclosure is needed before publication. The live policy pages could not be independently retrieved during implementation.

