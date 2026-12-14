# PDF embedding faces

These TTF assets are generated from the already self-hosted Word Editor fonts by
`frontend/scripts/build-pdf-editor-fonts.py`. Original Word WOFF2 files are unchanged.
The original copyright and SIL OFL notices are copied alongside these files.

FontTools reconstructs the TTF tables; variable faces are instantiated at regular
and bold weights. Glyph-table padding is normalized for fontkit's subset writer.
There is no glyph redesign. The manifest retains source paths, versions and licenses.
Only requested export faces are fetched; the browser preview continues using the
existing lazy Word font loader. Do not remove the OFL notices when redistributing.
