# PDF Editor runtime assets

These are unmodified assets from the installed `pdfjs-dist` 6.0.227 package.
PDF.js is Apache-2.0: https://github.com/mozilla/pdf.js/blob/master/LICENSE

The original license notices are retained in `LICENSE`, `standard_fonts/LICENSE_FOXIT`,
`standard_fonts/LICENSE_LIBERATION`, and the `LICENSE_*` files in `wasm/` and `iccs/`.
The Liberation fallback fonts are SIL OFL-1.1 and are included with explicit user approval.
Their original font names, copyright notices and license are unchanged.

The page-management implementation uses already-installed pdf-lib 1.17.1 (MIT):
https://github.com/Hopding/pdf-lib/blob/master/LICENSE.md

ZIP downloads use already-installed JSZip 3.10.1 under its MIT option:
https://github.com/Stuk/jszip/blob/main/LICENSE.markdown

No PDF scripting runtime is enabled by this editor. The viewer does not create
interactive action or scripting layers and does not execute PDF document actions.

Phase 02 uses @pdf-lib/fontkit 1.1.1 (MIT), the Hopding fork of fontkit:
https://github.com/Hopding/fontkit (the package metadata and README declare MIT).
The upstream copyright and full MIT notice are retained in `LICENSE_FONTKIT`:
https://github.com/foliojs/fontkit/blob/master/LICENSE

regenerator-runtime 0.14.1 (MIT) supplies the runtime required by fontkit's Indic
shaper. Its original notice is retained in `LICENSE_REGENERATOR_RUNTIME`:
https://github.com/facebook/regenerator/tree/main/packages/runtime

PDF embedding TTF copies of existing editor fonts and their original OFL notices
are under `/fonts/pdf-editor/`; Word Editor font assets are unchanged.
