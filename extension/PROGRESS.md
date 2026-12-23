# Progress

Implemented the independent MV3 application, shared file validation, server-stored sharing and receiving, conversion and compression controls, ZIP workflows, context menus, optional hover actions and local packaging.

## Limitations

Direct WebRTC sharing and receiving are not implemented in the extension. The extension rejects sharing above the server limit and does not promise P2P support. Legacy encrypted shares require their original secret and are not supported by code-only receiving.

Operations run in an offscreen document while the browser remains open. Browser shutdown or extension reload can interrupt processing; there is no resumable job recovery. Check the result before retrying a share to avoid duplicates. Browser-specific side panel and offscreen support must be checked on each target browser.

Remote links require explicit origin permission and cannot follow redirects or access authenticated content. Unsupported and ambiguous files can be selected manually. ZIP processing is capped at 100 MiB input and expanded data and 1,000 entries. Native Google Drive integration is outside this extension's scope.

