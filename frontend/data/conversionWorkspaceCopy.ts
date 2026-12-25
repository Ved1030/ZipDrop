// Only compact workspace copy is bundled with the existing converter clients.
export const CONVERSION_WORKSPACE_COPY: Record<string, { h1: string; intro: string; notes: string[]; privacy: string[] }> = {
  "pdf-to-word": {
    "h1": "PDF to Word",
    "intro": "Convert a PDF into a DOCX using Editable or Visual Fidelity mode, then review the generated Word document.",
    "notes": [
      "Input: PDF. Output: DOCX.",
      "Editable Word reconstructs supported text, tables and images. Visual Fidelity prioritizes page appearance using positioned elements.",
      "Complex columns, fonts and tables can change. Image-only scans do not become editable text merely by conversion."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "pdf-to-excel": {
    "h1": "PDF to Excel",
    "intro": "Extract supported PDF tables into an XLSX workbook for checking and further spreadsheet work.",
    "notes": [
      "Input: PDF. Output: XLSX.",
      "Upload and convert; this page does not expose table-region or worksheet-selection controls.",
      "Table boundaries, merged cells, reading order and numeric formats may need correction. Scanned tables are not a promised OCR workflow."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "pdf-to-ppt": {
    "h1": "PDF to PowerPoint",
    "intro": "Create PowerPoint slides from PDF pages with Editable or Visual Fidelity conversion and review the resulting PPTX.",
    "notes": [
      "Input: PDF. Output: PPTX.",
      "Editable and Visual Fidelity modes are available, with 150, 200, 300 or 600 DPI choices.",
      "Visual-fidelity slides can rely on rendered page imagery. Reconstructed text, objects and layouts may not behave like an original presentation."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "pdf-to-jpg": {
    "h1": "PDF to JPG",
    "intro": "Render selected PDF pages into JPG images with resolution, quality and grayscale options.",
    "notes": [
      "Input: PDF. Output: JPG; multiple-page output can be ZIP.",
      "Choose 72, 150, 200, 300 or 600 DPI, a page range, JPG quality and optional grayscale.",
      "Text and vectors become pixels. JPG is lossy and does not retain selectable text, links or form interaction."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "pdf-to-png": {
    "h1": "PDF to PNG",
    "intro": "Render PDF pages as PNG images with page-range, resolution and grayscale controls.",
    "notes": [
      "Input: PDF. Output: PNG; multiple-page output can be ZIP.",
      "Choose 72, 150, 200, 300 or 600 DPI, select pages and optionally enable grayscale.",
      "PNG page images are raster output, not editable PDF content. Transparency depends on rendering; it is not automatic background removal."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "pdf-to-txt": {
    "h1": "PDF to Text",
    "intro": "Extract available selectable text from a PDF into a plain-text download.",
    "notes": [
      "Input: PDF. Output: TXT.",
      "Upload and convert; no OCR or layout-reconstruction setting is offered here.",
      "Scans may yield little or no text. Columns, reading order, symbols and spacing can differ; images and visual formatting are not retained."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "pdf-to-html": {
    "h1": "PDF to HTML",
    "intro": "Convert supported PDF content into HTML, choosing embedded images or packaged resources.",
    "notes": [
      "Input: PDF. Output: HTML or ZIP with resources.",
      "The Embed images option switches between a self-contained HTML result and an HTML/resource ZIP.",
      "Fixed PDF layouts do not automatically become accessible, responsive web pages. Fonts, ordering and complex positioning can change."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "pdf-to-pdfa": {
    "h1": "PDF to PDF/A",
    "intro": "Request PDF/A-oriented conversion for a supported PDF and independently check the archival result.",
    "notes": [
      "Input: PDF. Output: PDF/A-oriented PDF.",
      "Choose PDF/A-1b, PDF/A-2b or PDF/A-3b. Successful conversion depends on the deployed archival tooling.",
      "Conversion is not certification. Embedded fonts, transparency, color profiles and unsupported structures can affect conformance or cause failure."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "word-to-pdf": {
    "h1": "Word to PDF",
    "intro": "Convert a supported Word document up to 50 MiB into PDF, then review page layout and fonts before sharing.",
    "notes": [
      "Input: DOC, DOCX. Output: PDF.",
      "Upload and convert; there are no page-layout overrides in this converter.",
      "Unavailable fonts may be substituted. Complex tables, fields, floating images and pagination can differ from desktop Word."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "excel-to-pdf": {
    "h1": "Excel to PDF",
    "intro": "Turn a supported Excel workbook into PDF pages for sharing or submission.",
    "notes": [
      "Input: XLSX, XLS. Output: PDF.",
      "Upload and convert; worksheet selection, print areas and page breaks are not configurable on this page.",
      "Workbook print settings, scaling, sheet layout and available fonts affect page output. Charts and formulas need review."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "ppt-to-pdf": {
    "h1": "PowerPoint to PDF",
    "intro": "Convert supported PowerPoint presentations into static PDF pages for review and distribution.",
    "notes": [
      "Input: PPTX, PPT. Output: PDF.",
      "Upload and convert; no slide-animation or presentation-playback settings are offered.",
      "Animations, transitions, audio, video and interactive presentation behavior are not preserved as live effects. Fonts and complex layouts can shift."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "word-to-txt": {
    "h1": "Word to Text",
    "intro": "Extract document text into a TXT file without Word page styling or embedded media.",
    "notes": [
      "Input: DOCX; the upload also accepts DOC, but legacy DOC extraction may fail. Output: TXT.",
      "Upload and convert; no typography or image options are needed for plain text.",
      "Supported text extraction can omit unsupported elements. Fonts, tables as visual grids, pictures and pagination are not preserved. DOCX is recommended because the extraction worker uses DOCX tooling."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "word-to-html": {
    "h1": "Word to HTML",
    "intro": "Export supported Word document content as HTML with embedded images or packaged resources.",
    "notes": [
      "Input: DOCX; the upload also accepts DOC, but legacy DOC extraction may fail. Output: HTML or ZIP with resources.",
      "Use Embed images to choose self-contained HTML or a resource package.",
      "Word pagination, complex styles and floating objects may change. Generated HTML still needs publication and accessibility review. DOCX is recommended because the extraction worker uses DOCX tooling."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "excel-to-csv": {
    "h1": "Excel to CSV",
    "intro": "Export supported workbook values to CSV, with multiple worksheets packaged as separate CSV files in a ZIP.",
    "notes": [
      "Input: XLSX; legacy XLS support is limited. Output: CSV or ZIP containing a CSV per worksheet.",
      "Upload and convert; there is no sheet-selection or delimiter control on this page.",
      "CSV loses formulas, workbook formatting, images, charts and macros. Cached values and merged-cell top-left values need checking."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "jpg-to-png": {
    "h1": "JPG to PNG",
    "intro": "Convert a JPG or JPEG into PNG without claiming to restore lost detail or remove its background.",
    "notes": [
      "Input: JPG, JPEG. Output: PNG.",
      "Upload and convert; no background-removal or resolution control is offered.",
      "PNG can be larger than JPG. The conversion does not recover lost JPEG detail or make an opaque background transparent."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "png-to-jpg": {
    "h1": "PNG to JPG",
    "intro": "Create JPG output from PNG with adjustable quality and a flattened background.",
    "notes": [
      "Input: PNG. Output: JPG.",
      "Adjust the JPG quality slider before conversion.",
      "JPG uses lossy encoding and has no alpha channel. Transparent areas are flattened onto a background, normally white in the converter."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "webp-to-jpg": {
    "h1": "WebP to JPG",
    "intro": "Convert a supported WebP image into a JPG with adjustable output quality.",
    "notes": [
      "Input: WebP. Output: JPG.",
      "Choose JPG quality using the available slider.",
      "JPG flattens transparency and uses lossy encoding. This workflow does not promise to preserve animated WebP frames."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "jpg-to-webp": {
    "h1": "JPG to WebP",
    "intro": "Create WebP output from a JPG photo using quality or lossless options.",
    "notes": [
      "Input: JPG, JPEG. Output: WebP.",
      "Choose lossy quality or enable the available lossless mode.",
      "Lossless re-encoding cannot restore detail lost in the source JPG. Output size depends on content and settings."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "png-to-webp": {
    "h1": "PNG to WebP",
    "intro": "Convert supported PNG images into WebP with lossy quality or lossless output options.",
    "notes": [
      "Input: PNG. Output: WebP.",
      "Choose quality for lossy output or enable lossless mode.",
      "Transparency depends on the source and output path; inspect edge detail and alpha. Conversion is not background removal and does not guarantee smaller files."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "svg-to-png": {
    "h1": "SVG to PNG",
    "intro": "Render supported SVG artwork into PNG with optional output dimensions and background color.",
    "notes": [
      "Input: SVG. Output: PNG.",
      "Set optional output width, height and background color.",
      "Rasterization creates a fixed pixel grid rather than editable vectors. External assets, fonts or unsupported SVG features can affect rendering."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "jpg-to-pdf": {
    "h1": "JPG to PDF Converter",
    "intro": "Convert one JPG or JPEG image into a PDF. Start by choosing your photo, then set the paper size, orientation and margins before converting.",
    "notes": [
      "Input: JPG, JPEG. Output: PDF.",
      "Choose A4, Letter, Legal, A3 or A5, portrait/landscape orientation and margin in points.",
      "The photo remains image-based rather than searchable text. Page fitting can introduce margins or scaling."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "png-to-pdf": {
    "h1": "PNG to PDF",
    "intro": "Place a PNG image into a PDF page with paper-size, orientation and margin controls.",
    "notes": [
      "Input: PNG. Output: PDF.",
      "Choose A4, Letter, Legal, A3 or A5, portrait/landscape and margin in points.",
      "PDF placement is image-based. Transparency and page background appearance should be checked in the result."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "images-to-pdf": {
    "h1": "Images to PDF",
    "intro": "Arrange supported images in order and combine them into a PDF with page-layout settings.",
    "notes": [
      "Input: JPG, JPEG, PNG, WebP, SVG. Output: PDF.",
      "Reorder using Move up/down, remove unwanted files, and choose page size, orientation and margin in points.",
      "Images remain image-based pages. Rendering SVG and supported image formats depends on the deployed converter; animated-frame preservation is not promised."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "txt-to-pdf": {
    "h1": "Text to PDF",
    "intro": "Turn a plain-text file into PDF pages with font, margin, alignment and page-number options.",
    "notes": [
      "Input: TXT. Output: PDF.",
      "Choose A4 or Letter, orientation, font family and size, alignment, margins in mm and optional page numbers.",
      "TXT has no original rich formatting. Encoding, missing glyphs and font availability can affect output."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "html-to-pdf": {
    "h1": "HTML to PDF Converter Online",
    "intro": "Convert an uploaded HTML or HTM file into a PDF. Start by choosing your file, then adjust the page settings and download the converted document.",
    "notes": [
      "Input: HTML, HTM. Output: PDF.",
      "Choose paper size, portrait/landscape, scale, margins in mm and whether to print backgrounds.",
      "Print rendering may differ from a browser page. External resources, scripts and unsupported features may be unavailable or restricted."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "csv-to-excel": {
    "h1": "CSV to Excel",
    "intro": "Import CSV rows into an XLSX workbook with encoding, delimiter and header options.",
    "notes": [
      "Input: CSV. Output: XLSX.",
      "Choose encoding and delimiter or auto-detect; set sheet name, header handling and rows to skip.",
      "CSV type inference can change leading zeros, dates or numeric-looking identifiers. CSV cannot supply missing workbook formatting."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  },
  "rtf-to-word": {
    "h1": "RTF to Word",
    "intro": "Convert a supported Rich Text Format document into a DOCX for further document editing.",
    "notes": [
      "Input: RTF. Output: DOCX.",
      "Upload and convert; no advanced layout settings are exposed here.",
      "RTF features, embedded objects and font availability can change the imported layout. Unsupported elements may not reconstruct fully."
    ],
    "privacy": [
      "The selected file is uploaded to the conversion backend.",
      "Local previews do not mean conversion stays on your device.",
      "Keep your original and inspect the downloaded output."
    ]
  }
};
