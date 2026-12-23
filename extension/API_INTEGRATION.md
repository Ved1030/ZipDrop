# API integration

The client targets https://api.getzipdrop.com. No private credentials are used. The existing API supplies the real share code and expiry.

* POST /api/upload: multipart field files, up to 80 MiB.
* POST /api/upload-session: standard transport metadata, followed by 4 MiB POST /api/upload-standard-chunk/{sessionId}/{fileIndex}/{chunkIndex}, then POST /api/upload-finalize/{sessionId}. X-Upload-Token authorizes chunks and finalization. DELETE /api/upload-session/{sessionId} attempts cancellation.
* GET /api/receive/{code}: server-stored file metadata. Download URLs must be on the API origin and match /download/{code}/{index}.
* POST /convert/{operation} and /compress/{format}: multipart file and supported options; binary response. No fabricated progress is shown for these requests.

The registry in lib/core.ts lists available conversions. PDF to Word, Excel, PowerPoint, PDF/A, JPG, PNG, text and HTML; Word to PDF, text and HTML; Excel to PDF and CSV; PowerPoint to PDF; CSV to Excel; text and HTML to PDF; RTF to Word; JPG and PNG to PDF; JPG, PNG, WEBP and SVG conversions as listed in the registry. Server availability and tool-specific limits still apply. PDF, office and image conversion limits follow the repository's upload policies. ZIP creation and extraction use bundled fflate locally.

The website's direct WebRTC workflow is not integrated. No backend changes were made. Production API reachability from installed extensions requires verification in the target browser.

