export interface ConversionContent {
 slug: string; title: string; h1: string; intro: string; meta: string; input: string; output: string;
 settings: string; limitations: string; usecase: string; steps: string[];
 faqs: [string, string][]; links: [string, string][];
}
export const CONVERSION_CONTENT: Record<string, ConversionContent> = {
  "pdf-to-word": {
    "slug": "pdf-to-word",
    "title": "PDF to Word Converter – Editable DOCX Online | ZipDrop",
    "h1": "PDF to Word",
    "intro": "Convert a PDF into a DOCX using Editable or Visual Fidelity mode, then review the generated Word document.",
    "meta": "Convert PDF to DOCX with Editable or Visual Fidelity mode. Review reconstructed text, tables and images; scanned pages do not become editable text.",
    "input": "PDF",
    "output": "DOCX",
    "settings": "Editable Word reconstructs supported text, tables and images. Visual Fidelity prioritizes page appearance using positioned elements.",
    "limitations": "Complex columns, fonts and tables can change. Image-only scans do not become editable text merely by conversion.",
    "usecase": "Revise a report or update wording in a converted document.",
    "steps": [
      "Select a PDF that contains the content you need.",
      "Choose Editable Word for revision or Visual Fidelity for page appearance.",
      "Convert, download the DOCX and inspect its text flow and tables."
    ],
    "faqs": [
      [
        "Which PDF to Word mode should I choose?",
        "Choose Editable Word when you want to revise text and tables. Choose Visual Fidelity when page appearance matters more than flexible document flow. Neither mode guarantees identical formatting."
      ],
      [
        "Will a scanned PDF become editable text?",
        "Do not rely on this workflow for OCR. A scan can remain an image rather than editable text. Selectable source text generally offers a better basis for reconstruction."
      ],
      [
        "Why did my Word layout change?",
        "PDF positions content on fixed pages, while Word uses paragraphs and document flow. Fonts, columns, tables and positioned elements can be reconstructed differently."
      ],
      [
        "Can I edit the PDF directly instead?",
        "Yes. Open the native PDF Editor for supported direct PDF text changes and annotations. This converter produces a separate DOCX and does not edit the original PDF."
      ]
    ],
    "links": [
      [
        "PDF to Excel",
        "/conversion/pdf-to-excel"
      ],
      [
        "Word to PDF",
        "/conversion/word-to-pdf"
      ],
      [
        "Convert files without installing software",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "pdf-to-excel": {
    "slug": "pdf-to-excel",
    "title": "PDF to Excel – Extract Tables to XLSX | ZipDrop",
    "h1": "PDF to Excel",
    "intro": "Extract supported PDF tables into an XLSX workbook for checking and further spreadsheet work.",
    "meta": "Extract supported PDF tables into an XLSX workbook online. Review reconstructed rows, merged cells and numbers before using the converted spreadsheet.",
    "input": "PDF",
    "output": "XLSX",
    "settings": "Upload and convert; this page does not expose table-region or worksheet-selection controls.",
    "limitations": "Table boundaries, merged cells, reading order and numeric formats may need correction. Scanned tables are not a promised OCR workflow.",
    "usecase": "Move tabular report data into a workbook for analysis.",
    "steps": [
      "Upload the PDF containing your tables.",
      "Run conversion and download the workbook.",
      "Check column alignment, headings and values against the source."
    ],
    "faqs": [
      [
        "Does PDF to Excel recover formulas?",
        "No. A PDF normally contains displayed values rather than the original workbook formulas. Review extracted values before adding calculations in a spreadsheet application."
      ],
      [
        "Why do some table columns need correction?",
        "Spacing and drawn lines do not always encode a table structure. Merged cells, multiple columns and irregular layouts can be reconstructed into unexpected rows or columns."
      ],
      [
        "Can it read scanned table images?",
        "OCR is not promised by this converter. If the PDF contains only page images, structured extraction may be empty or incomplete."
      ],
      [
        "Should I trust extracted amounts without checking?",
        "No. Compare totals, decimal separators, dates and column headings against the PDF before relying on the workbook."
      ]
    ],
    "links": [
      [
        "Excel to CSV",
        "/conversion/excel-to-csv"
      ],
      [
        "Excel to PDF",
        "/conversion/excel-to-pdf"
      ],
      [
        "Convert files without installing software",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "pdf-to-ppt": {
    "slug": "pdf-to-ppt",
    "title": "PDF to PowerPoint – Convert PDF to PPTX | ZipDrop",
    "h1": "PDF to PowerPoint",
    "intro": "Create PowerPoint slides from PDF pages with Editable or Visual Fidelity conversion and review the resulting PPTX.",
    "meta": "Convert PDF pages to PPTX with Editable or Visual Fidelity mode. Review text layout or rendered slide backgrounds before presenting or adding content.",
    "input": "PDF",
    "output": "PPTX",
    "settings": "Editable and Visual Fidelity modes are available, with 150, 200, 300 or 600 DPI choices.",
    "limitations": "Visual-fidelity slides can rely on rendered page imagery. Reconstructed text, objects and layouts may not behave like an original presentation.",
    "usecase": "Reuse a PDF handout in a presentation or prepare slides for further revision.",
    "steps": [
      "Add the PDF you want to present.",
      "Choose a conversion mode and available DPI setting.",
      "Convert and check slide appearance and object editability in the PPTX."
    ],
    "faqs": [
      [
        "Are all converted slide elements editable?",
        "No. Editable mode attempts reconstruction, while visual-fidelity output prioritizes appearance and can contain page imagery. Complex content may not become independent PowerPoint objects."
      ],
      [
        "What does the DPI setting change?",
        "DPI controls the resolution used for rendered content. Higher values can improve raster detail while increasing file size and processing work."
      ],
      [
        "Will PDF pages become my original slide design?",
        "A PDF does not retain every original presentation object or editing relationship. Review placement, font substitution and slide dimensions after conversion."
      ],
      [
        "Does conversion restore animations or transitions?",
        "No. Static PDF pages do not contain the original PowerPoint animation sequence. Add any required animation separately in presentation software."
      ]
    ],
    "links": [
      [
        "PowerPoint to PDF",
        "/conversion/ppt-to-pdf"
      ],
      [
        "PDF to JPG",
        "/conversion/pdf-to-jpg"
      ],
      [
        "Convert files without installing software",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "pdf-to-jpg": {
    "slug": "pdf-to-jpg",
    "title": "PDF to JPG – Export PDF Pages as Images | ZipDrop",
    "h1": "PDF to JPG",
    "intro": "Render selected PDF pages into JPG images with resolution, quality and grayscale options.",
    "meta": "Convert selected PDF pages to JPG images with resolution and quality controls. Choose page ranges, inspect details and download the resulting images.",
    "input": "PDF",
    "output": "JPG; multiple-page output can be ZIP",
    "settings": "Choose 72, 150, 200, 300 or 600 DPI, a page range, JPG quality and optional grayscale.",
    "limitations": "Text and vectors become pixels. JPG is lossy and does not retain selectable text, links or form interaction.",
    "usecase": "Create page previews or image copies of document pages.",
    "steps": [
      "Select a PDF and choose all pages or a supported range.",
      "Set DPI, JPG quality and grayscale only if wanted.",
      "Convert and download the JPG result or multi-page ZIP."
    ],
    "faqs": [
      [
        "How do I export only selected PDF pages?",
        "Use the Pages field with the supported page-range syntax instead of leaving it at all pages. Check the resulting pages before sharing."
      ],
      [
        "Why did I download a ZIP?",
        "Multiple rendered pages are packaged together for download. Extract the archive to access the individual page images."
      ],
      [
        "Will the JPG keep searchable text?",
        "No. The page is rasterized into pixels. Retain the PDF when selectable text, links or form fields are needed."
      ],
      [
        "How should I choose DPI and quality?",
        "Use enough resolution for the intended display or print size, then check text detail. Higher DPI and JPG quality typically produce larger output."
      ]
    ],
    "links": [
      [
        "PDF to PNG",
        "/conversion/pdf-to-png"
      ],
      [
        "JPG to PDF",
        "/conversion/jpg-to-pdf"
      ],
      [
        "Guide to file conversion",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "pdf-to-png": {
    "slug": "pdf-to-png",
    "title": "PDF to PNG – Render Selected Pages Online | ZipDrop",
    "h1": "PDF to PNG",
    "intro": "Render PDF pages as PNG images with page-range, resolution and grayscale controls.",
    "meta": "Render selected PDF pages as PNG images with resolution, page-range and grayscale controls. Check text and image detail before downloading the result.",
    "input": "PDF",
    "output": "PNG; multiple-page output can be ZIP",
    "settings": "Choose 72, 150, 200, 300 or 600 DPI, select pages and optionally enable grayscale.",
    "limitations": "PNG page images are raster output, not editable PDF content. Transparency depends on rendering; it is not automatic background removal.",
    "usecase": "Prepare crisp document screenshots for instructions or slides.",
    "steps": [
      "Upload the PDF and select the page scope.",
      "Choose DPI and whether color should be retained.",
      "Convert and inspect the downloaded PNG pages or ZIP."
    ],
    "faqs": [
      [
        "Is PNG output still a PDF document?",
        "No. Each rendered page becomes an image. Original text selection, bookmarks and interactive form behavior are not retained in PNG."
      ],
      [
        "Does PNG make the PDF background transparent?",
        "Do not assume so. Rendering a PDF page is not the same as removing its background. Inspect the actual PNG result."
      ],
      [
        "Can I choose a smaller page range?",
        "Yes. Use the available Pages control to limit output, then verify the selected pages in the download."
      ],
      [
        "Why are my PNG files large?",
        "Page dimensions and DPI determine the number of pixels. PNG compression can be less compact than JPG for photographic page content."
      ]
    ],
    "links": [
      [
        "PDF to JPG",
        "/conversion/pdf-to-jpg"
      ],
      [
        "PNG to PDF",
        "/conversion/png-to-pdf"
      ],
      [
        "Guide to file conversion",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "pdf-to-txt": {
    "slug": "pdf-to-txt",
    "title": "PDF to Text – Extract Selectable Text to TXT | ZipDrop",
    "h1": "PDF to Text",
    "intro": "Extract available selectable text from a PDF into a plain-text download.",
    "meta": "Extract selectable PDF text into a TXT download without page styling. Check reading order and missing content; image-only scans require separate OCR.",
    "input": "PDF",
    "output": "TXT",
    "settings": "Upload and convert; no OCR or layout-reconstruction setting is offered here.",
    "limitations": "Scans may yield little or no text. Columns, reading order, symbols and spacing can differ; images and visual formatting are not retained.",
    "usecase": "Copy document wording for searching, review or text cleanup.",
    "steps": [
      "Choose a PDF containing selectable text.",
      "Start text extraction and save the TXT output.",
      "Compare reading order and special characters with the source."
    ],
    "faqs": [
      [
        "Is PDF to Text an OCR tool?",
        "No. This workflow extracts available PDF text. A page containing only a scanned image may produce no useful text."
      ],
      [
        "Will tables and columns keep their layout?",
        "Plain text does not retain page geometry. Text from columns or table cells may appear in a different order and require cleanup."
      ],
      [
        "Are pictures included in the TXT file?",
        "No. TXT contains text characters rather than embedded pictures, drawing objects or page backgrounds."
      ],
      [
        "What can I do with the extracted text?",
        "Search or copy it, then use text formatting, comparison or cleanup tools. Check numbers and unusual glyphs before reusing important content."
      ]
    ],
    "links": [
      [
        "Text to PDF",
        "/conversion/txt-to-pdf"
      ],
      [
        "PDF to Word",
        "/conversion/pdf-to-word"
      ],
      [
        "Convert files without installing software",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "pdf-to-html": {
    "slug": "pdf-to-html",
    "title": "PDF to HTML – Convert Document Content Online | ZipDrop",
    "h1": "PDF to HTML",
    "intro": "Convert supported PDF content into HTML, choosing embedded images or packaged resources.",
    "meta": "Convert supported PDF content to HTML for review in a browser. Inspect reading order, fonts, images and layout before using the converted files.",
    "input": "PDF",
    "output": "HTML or ZIP with resources",
    "settings": "The Embed images option switches between a self-contained HTML result and an HTML/resource ZIP.",
    "limitations": "Fixed PDF layouts do not automatically become accessible, responsive web pages. Fonts, ordering and complex positioning can change.",
    "usecase": "Prepare document content for inspection or later web editing.",
    "steps": [
      "Upload the PDF to convert.",
      "Choose whether images should be embedded in HTML.",
      "Download the HTML or ZIP and review text, resources and layout."
    ],
    "faqs": [
      [
        "Why can PDF to HTML return a ZIP?",
        "When images are not embedded, the HTML and supporting resources can be packaged together. Keep their relative paths intact after extraction."
      ],
      [
        "Does the result automatically become a responsive website?",
        "No. Converting fixed-page PDF content does not guarantee responsive layout, semantic headings or accessible reading order."
      ],
      [
        "Can I get text from image-only scans?",
        "This is not an advertised OCR workflow. Scanned pages can remain images or lack useful extracted text."
      ],
      [
        "What should I check before publishing the HTML?",
        "Review reading order, links, images, font substitutions and accessibility. Treat generated HTML as material to inspect rather than a ready-made website."
      ]
    ],
    "links": [
      [
        "Word to HTML",
        "/conversion/word-to-html"
      ],
      [
        "PDF to Text",
        "/conversion/pdf-to-txt"
      ],
      [
        "Convert files without installing software",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "pdf-to-pdfa": {
    "slug": "pdf-to-pdfa",
    "title": "PDF to PDF/A – Prepare an Archival PDF | ZipDrop",
    "h1": "PDF to PDF/A",
    "intro": "Request PDF/A-oriented conversion for a supported PDF and independently check the archival result.",
    "meta": "Convert a PDF toward PDF/A archival output. Review the converted document and validate it against your required standard; certification is not promised.",
    "input": "PDF",
    "output": "PDF/A-oriented PDF",
    "settings": "Choose PDF/A-1b, PDF/A-2b or PDF/A-3b. Successful conversion depends on the deployed archival tooling.",
    "limitations": "Conversion is not certification. Embedded fonts, transparency, color profiles and unsupported structures can affect conformance or cause failure.",
    "usecase": "Prepare a document for an archive that specifies a PDF/A profile.",
    "steps": [
      "Check the archive's required PDF/A profile.",
      "Upload your PDF and choose the matching available conformance option.",
      "Convert, then validate the result with an independent PDF/A checker."
    ],
    "faqs": [
      [
        "Is the downloaded PDF/A certified?",
        "No. This converter does not provide certification or a guarantee of acceptance. Use an independent validator and follow the receiving archive's requirements."
      ],
      [
        "Which PDF/A level should I select?",
        "Select the exact profile requested by your archive. The page offers 1b, 2b and 3b options; these profiles have different supported document features."
      ],
      [
        "Why can archival conversion fail?",
        "Missing conversion tooling, unsupported encryption, font embedding problems or incompatible document features can prevent creation of a suitable result."
      ],
      [
        "Does PDF/A conversion add searchable text to scans?",
        "No OCR is promised. An image-only source can remain image-based even when its container is converted for archival use."
      ]
    ],
    "links": [
      [
        "PDF to Word",
        "/conversion/pdf-to-word"
      ],
      [
        "PDF to PNG",
        "/conversion/pdf-to-png"
      ],
      [
        "Convert files without installing software",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "word-to-pdf": {
    "slug": "word-to-pdf",
    "title": "Word to PDF – Convert DOC and DOCX Online | ZipDrop",
    "h1": "Word to PDF",
    "intro": "Convert a supported Word document into PDF, then review page layout and fonts before sharing.",
    "meta": "Convert DOC and DOCX files up to 50 MiB to PDF without an account. Review page breaks, tables and substituted fonts before sharing the finished document.",
    "input": "DOC, DOCX",
    "output": "PDF",
    "settings": "Upload and convert; there are no page-layout overrides in this converter.",
    "limitations": "Unavailable fonts may be substituted. Complex tables, fields, floating images and pagination can differ from desktop Word.",
    "usecase": "Prepare an invoice, letter or report for viewing without Word.",
    "steps": [
      "Save the source as a supported DOC or DOCX.",
      "Upload it and start PDF conversion.",
      "Download and inspect page breaks, fonts and tables."
    ],
    "faqs": [
      [
        "Will my PDF look exactly like Microsoft Word?",
        "Not necessarily. The conversion environment can use different fonts or layout metrics, and complex document features may render differently."
      ],
      [
        "Can I fix a font substitution here?",
        "This converter has no font replacement control. Update the source document to use an available font, then convert and review again."
      ],
      [
        "Can I choose page margins during conversion?",
        "No margin control is exposed here. Set the intended page layout in the source document before converting."
      ],
      [
        "Will the PDF remain a Word-editable file?",
        "The output is a PDF rather than a DOCX. Keep the original Word file for full document editing, or use supported native PDF editing for later PDF changes."
      ]
    ],
    "links": [
      [
        "PDF to Word",
        "/conversion/pdf-to-word"
      ],
      [
        "Word to Text",
        "/conversion/word-to-txt"
      ],
      [
        "Convert files without installing software",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "excel-to-pdf": {
    "slug": "excel-to-pdf",
    "title": "Excel to PDF – Convert XLSX and XLS Sheets | ZipDrop",
    "h1": "Excel to PDF",
    "intro": "Turn a supported Excel workbook into PDF pages for sharing or submission.",
    "meta": "Convert supported XLS and XLSX workbooks to PDF online. Review worksheets, print areas, scaling and page breaks in the downloaded document.",
    "input": "XLSX, XLS",
    "output": "PDF",
    "settings": "Upload and convert; worksheet selection, print areas and page breaks are not configurable on this page.",
    "limitations": "Workbook print settings, scaling, sheet layout and available fonts affect page output. Charts and formulas need review.",
    "usecase": "Share a workbook snapshot with someone who does not need spreadsheet editing.",
    "steps": [
      "Review worksheets, print areas and page breaks in the original workbook.",
      "Upload the supported Excel file and convert it.",
      "Check all generated PDF pages for clipped columns or unexpected blank areas."
    ],
    "faqs": [
      [
        "Can I select worksheets in this converter?",
        "No sheet picker is exposed on this page. Prepare the source workbook and review which worksheets appear in the PDF."
      ],
      [
        "Why are columns split across PDF pages?",
        "Spreadsheet width, print areas, scaling and page-break settings affect pagination. Adjust those settings in the workbook before another conversion."
      ],
      [
        "Can the PDF retain editable Excel formulas?",
        "No. A PDF is a static page representation, not an editable workbook. Check displayed calculation results against the source."
      ],
      [
        "What should I inspect before submitting the PDF?",
        "Check worksheet coverage, clipped rows or columns, charts, page breaks and readable font sizes on every generated page."
      ]
    ],
    "links": [
      [
        "Excel to CSV",
        "/conversion/excel-to-csv"
      ],
      [
        "CSV to Excel",
        "/conversion/csv-to-excel"
      ],
      [
        "Convert files without installing software",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "ppt-to-pdf": {
    "slug": "ppt-to-pdf",
    "title": "PowerPoint to PDF – Convert PPT and PPTX | ZipDrop",
    "h1": "PowerPoint to PDF",
    "intro": "Convert supported PowerPoint presentations into static PDF pages for review and distribution.",
    "meta": "Convert PowerPoint presentations to static PDF pages online. Review slide dimensions and fonts; animations and transitions do not become interactive.",
    "input": "PPTX, PPT",
    "output": "PDF",
    "settings": "Upload and convert; no slide-animation or presentation-playback settings are offered.",
    "limitations": "Animations, transitions, audio, video and interactive presentation behavior are not preserved as live effects. Fonts and complex layouts can shift.",
    "usecase": "Distribute a slide deck as a static handout.",
    "steps": [
      "Check the presentation's slide order and visible content.",
      "Upload the supported PPT or PPTX and convert it.",
      "Review each PDF page for fonts, diagrams and static slide content."
    ],
    "faqs": [
      [
        "Will animations play in the PDF?",
        "No. PDF output is static and does not reproduce a PowerPoint animation or transition sequence."
      ],
      [
        "Are embedded videos and audio retained as playable media?",
        "Do not rely on media playback in this conversion. Review static representations and share the source presentation separately if playback matters."
      ],
      [
        "Why does slide text wrap differently?",
        "Font availability and layout differences in the conversion environment can alter text wrapping or object placement."
      ],
      [
        "Can I edit slides in this tool?",
        "No. This tool converts an existing presentation to PDF. It is not a PowerPoint slide editor."
      ]
    ],
    "links": [
      [
        "PDF to PowerPoint",
        "/conversion/pdf-to-ppt"
      ],
      [
        "PDF to JPG",
        "/conversion/pdf-to-jpg"
      ],
      [
        "Convert files without installing software",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "word-to-txt": {
    "slug": "word-to-txt",
    "title": "Word to Text – Extract DOCX Wording as TXT | ZipDrop",
    "h1": "Word to Text",
    "intro": "Extract document text into a TXT file without Word page styling or embedded media.",
    "meta": "Extract text from supported Word documents into a TXT download. Page formatting, images and layout are not retained; review the resulting wording.",
    "input": "DOCX; the upload also accepts DOC, but legacy DOC extraction may fail",
    "output": "TXT",
    "settings": "Upload and convert; no typography or image options are needed for plain text.",
    "limitations": "Supported text extraction can omit unsupported elements. Fonts, tables as visual grids, pictures and pagination are not preserved. DOCX is recommended because the extraction worker uses DOCX tooling.",
    "usecase": "Reuse document wording in a plain-text workflow.",
    "steps": [
      "Choose a supported Word document.",
      "Convert it to text and download the TXT file.",
      "Check headings, table text and symbols before copying the content."
    ],
    "faqs": [
      [
        "What formatting survives Word to Text?",
        "TXT retains characters and line breaks supported by extraction, not fonts, colors, page layout or embedded objects."
      ],
      [
        "Will table cells stay in a table?",
        "The output is plain text rather than a spreadsheet or formatted table. Review cell order and separators before reuse."
      ],
      [
        "Does it include text inside pictures?",
        "No OCR is promised for image content. Words that exist only in a picture may not appear in the TXT output."
      ],
      [
        "Can I recover my original DOCX from the TXT?",
        "No. Plain text does not retain the source document's styles or media. Keep the original Word file."
      ]
    ],
    "links": [
      [
        "Text to PDF",
        "/conversion/txt-to-pdf"
      ],
      [
        "Word to HTML",
        "/conversion/word-to-html"
      ],
      [
        "Convert files without installing software",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "word-to-html": {
    "slug": "word-to-html",
    "title": "Word to HTML – Export Document Content for Web | ZipDrop",
    "h1": "Word to HTML",
    "intro": "Export supported Word document content as HTML with embedded images or packaged resources.",
    "meta": "Convert supported Word document content into HTML online. Inspect fonts, images and structure in the downloaded output before publishing or editing it.",
    "input": "DOCX; the upload also accepts DOC, but legacy DOC extraction may fail",
    "output": "HTML or ZIP with resources",
    "settings": "Use Embed images to choose self-contained HTML or a resource package.",
    "limitations": "Word pagination, complex styles and floating objects may change. Generated HTML still needs publication and accessibility review. DOCX is recommended because the extraction worker uses DOCX tooling.",
    "usecase": "Move document content into a web-editing workflow.",
    "steps": [
      "Select the supported Word document.",
      "Choose embedded images or packaged resources.",
      "Convert and review the HTML text, image paths and structure."
    ],
    "faqs": [
      [
        "What does Embed images change?",
        "Embedding keeps supported image data in the HTML. Without embedding, images and HTML can be delivered together in a ZIP."
      ],
      [
        "Will the HTML preserve Word page breaks exactly?",
        "Not reliably. Word's page layout and HTML's flow model differ, especially for floating objects and complex styles."
      ],
      [
        "Can I publish the output without checking it?",
        "Review links, image resources, headings and accessibility first. Generated markup may require cleanup for your website."
      ],
      [
        "Does conversion create an editable Word document too?",
        "No. This output is HTML or a resource ZIP. Retain the DOCX separately for Word editing."
      ]
    ],
    "links": [
      [
        "HTML to PDF",
        "/conversion/html-to-pdf"
      ],
      [
        "Word to Text",
        "/conversion/word-to-txt"
      ],
      [
        "Convert files without installing software",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "excel-to-csv": {
    "slug": "excel-to-csv",
    "title": "Excel to CSV – Export Workbook Values Online | ZipDrop",
    "h1": "Excel to CSV",
    "intro": "Export supported workbook values to CSV, with multiple worksheets packaged as separate CSV files in a ZIP.",
    "meta": "Export supported Excel worksheets as CSV data online. Review delimiters, sheet output, formulas and displayed values before using the resulting files.",
    "input": "XLSX; legacy XLS support is limited",
    "output": "CSV or ZIP containing a CSV per worksheet",
    "settings": "Upload and convert; there is no sheet-selection or delimiter control on this page.",
    "limitations": "CSV loses formulas, workbook formatting, images, charts and macros. Cached values and merged-cell top-left values need checking.",
    "usecase": "Transfer table values into a database or another spreadsheet application.",
    "steps": [
      "Choose the workbook whose values you need.",
      "Convert and download the CSV or multi-worksheet ZIP.",
      "Review encoding, dates, numbers and each worksheet's exported values."
    ],
    "faqs": [
      [
        "Why did Excel to CSV return a ZIP?",
        "A workbook with multiple worksheets can produce one CSV per sheet, packaged in a ZIP. A single worksheet can produce a CSV directly."
      ],
      [
        "Do Excel formulas survive as live formulas?",
        "No. Export uses available values rather than preserving an interactive formula workbook. Cached results can be missing or outdated."
      ],
      [
        "What happens to merged cells and formatting?",
        "CSV has no merged cells, colors or workbook styles. Only the merged area's top-left value may remain, with other cells empty."
      ],
      [
        "Should I use XLSX instead of an old XLS file?",
        "XLSX is recommended for this workflow. Legacy XLS support is limited, so check errors and the generated values."
      ]
    ],
    "links": [
      [
        "CSV to Excel",
        "/conversion/csv-to-excel"
      ],
      [
        "Excel to PDF",
        "/conversion/excel-to-pdf"
      ],
      [
        "Convert files without installing software",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "jpg-to-png": {
    "slug": "jpg-to-png",
    "title": "JPG to PNG – Convert JPEG Images Online | ZipDrop",
    "h1": "JPG to PNG",
    "intro": "Convert a JPG or JPEG into PNG without claiming to restore lost detail or remove its background.",
    "meta": "Convert JPG images to PNG online for compatible image workflows. Existing JPEG quality loss cannot be restored, and backgrounds do not become transparent.",
    "input": "JPG, JPEG",
    "output": "PNG",
    "settings": "Upload and convert; no background-removal or resolution control is offered.",
    "limitations": "PNG can be larger than JPG. The conversion does not recover lost JPEG detail or make an opaque background transparent.",
    "usecase": "Prepare a photo for a workflow that requires PNG format.",
    "steps": [
      "Select a JPG or JPEG image.",
      "Convert to PNG and download the result.",
      "Check dimensions, file size and whether the receiving application accepts it."
    ],
    "faqs": [
      [
        "Will PNG restore quality lost in the JPG?",
        "No. Converting formats cannot reconstruct detail already removed by JPEG compression."
      ],
      [
        "Does JPG to PNG make the background transparent?",
        "No. A JPG has no alpha channel. Background removal is a separate server-processed image tool."
      ],
      [
        "Why is my PNG larger than the JPG?",
        "PNG uses a different compression method and can be much larger for photographs even when the visible content is similar."
      ],
      [
        "Can I resize the photo here?",
        "This converter exposes no resize setting. Use Image Resizer when you need different pixel dimensions."
      ]
    ],
    "links": [
      [
        "PNG to JPG",
        "/conversion/png-to-jpg"
      ],
      [
        "JPG to WebP",
        "/conversion/jpg-to-webp"
      ],
      [
        "Guide to file conversion",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "png-to-jpg": {
    "slug": "png-to-jpg",
    "title": "PNG to JPG – Flatten Transparency and Convert | ZipDrop",
    "h1": "PNG to JPG",
    "intro": "Create JPG output from PNG with adjustable quality and a flattened background.",
    "meta": "Convert a PNG image to JPG with adjustable output quality. Transparency is flattened onto a background; inspect edges and colours before downloading.",
    "input": "PNG",
    "output": "JPG",
    "settings": "Adjust the JPG quality slider before conversion.",
    "limitations": "JPG uses lossy encoding and has no alpha channel. Transparent areas are flattened onto a background, normally white in the converter.",
    "usecase": "Prepare a photographic PNG for an application that needs JPG.",
    "steps": [
      "Choose the PNG and inspect whether it has transparency.",
      "Set JPG quality and convert the image.",
      "Check the flattened background, edges and downloaded file size."
    ],
    "faqs": [
      [
        "What happens to transparent PNG pixels?",
        "JPG cannot store transparency. The converter composites transparent areas onto a background, normally white."
      ],
      [
        "Will JPG output be smaller?",
        "It can be, particularly for photographs, but size reduction is not guaranteed for every image or quality setting."
      ],
      [
        "Which quality should I select?",
        "Use the lowest setting that keeps the details you need after inspection. Higher quality typically increases output size."
      ],
      [
        "Is JPG appropriate for a transparent logo?",
        "Often not. If transparency and sharp graphic edges matter, keep a suitable PNG or supported WebP output instead."
      ]
    ],
    "links": [
      [
        "JPG to PNG",
        "/conversion/jpg-to-png"
      ],
      [
        "PNG to WebP",
        "/conversion/png-to-webp"
      ],
      [
        "Guide to file conversion",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "webp-to-jpg": {
    "slug": "webp-to-jpg",
    "title": "WebP to JPG – Convert Images for Compatibility | ZipDrop",
    "h1": "WebP to JPG",
    "intro": "Convert a supported WebP image into a JPG with adjustable output quality.",
    "meta": "Convert a supported WebP image to JPG with output-quality controls. Transparency is flattened; review the result and do not expect animation preservation.",
    "input": "WebP",
    "output": "JPG",
    "settings": "Choose JPG quality using the available slider.",
    "limitations": "JPG flattens transparency and uses lossy encoding. This workflow does not promise to preserve animated WebP frames.",
    "usecase": "Open a WebP picture in software that accepts JPG but not WebP.",
    "steps": [
      "Choose the WebP image and note any transparency or animation.",
      "Select JPG quality and start conversion.",
      "Inspect the downloaded image and flattened background."
    ],
    "faqs": [
      [
        "Will an animated WebP stay animated?",
        "No animation preservation is promised. JPG is a still-image format; retain the original when all animation frames matter."
      ],
      [
        "Can JPG keep WebP transparency?",
        "No. Transparent pixels must be flattened onto an opaque background."
      ],
      [
        "Does conversion improve a blurry WebP?",
        "No. A new format cannot recover detail missing from the source, and JPG can add compression artifacts."
      ],
      [
        "Why convert WebP to JPG?",
        "JPG is useful for applications or upload forms that do not accept WebP. Check the receiving application's format and size requirements."
      ]
    ],
    "links": [
      [
        "JPG to WebP",
        "/conversion/jpg-to-webp"
      ],
      [
        "PNG to JPG",
        "/conversion/png-to-jpg"
      ],
      [
        "Guide to file conversion",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "jpg-to-webp": {
    "slug": "jpg-to-webp",
    "title": "JPG to WebP – Choose Lossy or Lossless Output | ZipDrop",
    "h1": "JPG to WebP",
    "intro": "Create WebP output from a JPG photo using quality or lossless options.",
    "meta": "Convert JPG images to WebP with lossy quality or lossless output options. Compare size and detail; lost JPEG information cannot be restored.",
    "input": "JPG, JPEG",
    "output": "WebP",
    "settings": "Choose lossy quality or enable the available lossless mode.",
    "limitations": "Lossless re-encoding cannot restore detail lost in the source JPG. Output size depends on content and settings.",
    "usecase": "Prepare a compatible photo format for a website.",
    "steps": [
      "Upload the JPG or JPEG.",
      "Choose lossy quality or enable lossless mode.",
      "Convert and compare appearance, compatibility and output bytes."
    ],
    "faqs": [
      [
        "Does lossless WebP restore the original photo?",
        "No. It can avoid further lossy encoding of the decoded JPG pixels, but it cannot undo earlier JPEG compression."
      ],
      [
        "Can WebP always reduce file size?",
        "No. Size depends on image content, encoder settings and the original compression. Compare the actual download."
      ],
      [
        "When does the quality slider apply?",
        "The quality setting is for lossy output. The available lossless option uses a different encoding path."
      ],
      [
        "Can I use the file in every application?",
        "Check destination support for WebP. Some upload forms and older software require JPG or PNG instead."
      ]
    ],
    "links": [
      [
        "WebP to JPG",
        "/conversion/webp-to-jpg"
      ],
      [
        "JPG to PNG",
        "/conversion/jpg-to-png"
      ],
      [
        "Guide to file conversion",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "png-to-webp": {
    "slug": "png-to-webp",
    "title": "PNG to WebP – Convert with Quality Options | ZipDrop",
    "h1": "PNG to WebP",
    "intro": "Convert supported PNG images into WebP with lossy quality or lossless output options.",
    "meta": "Convert PNG images to WebP using lossy quality or lossless output options. Review transparency, fine detail and the downloaded file size.",
    "input": "PNG",
    "output": "WebP",
    "settings": "Choose quality for lossy output or enable lossless mode.",
    "limitations": "Transparency depends on the source and output path; inspect edge detail and alpha. Conversion is not background removal and does not guarantee smaller files.",
    "usecase": "Prepare graphics or images for a WebP-compatible website.",
    "steps": [
      "Add your PNG and check transparent regions.",
      "Choose lossy quality or lossless conversion.",
      "Download and inspect transparency, fine edges and size."
    ],
    "faqs": [
      [
        "Can WebP retain transparent areas from a PNG?",
        "The encoder supports alpha, but review the actual exported edges and transparency before using the file."
      ],
      [
        "Should I choose lossy or lossless?",
        "Lossless can suit graphics where exact decoded pixels matter; lossy quality offers a size/detail trade-off. Compare outputs for your use case."
      ],
      [
        "Will conversion remove a solid background?",
        "No. Changing PNG to WebP does not identify or remove a background. Use the separate background remover if needed."
      ],
      [
        "Is the WebP guaranteed to be smaller?",
        "No. A small optimized PNG or certain graphics can already be compact. Check actual bytes and destination compatibility."
      ]
    ],
    "links": [
      [
        "PNG to JPG",
        "/conversion/png-to-jpg"
      ],
      [
        "JPG to WebP",
        "/conversion/jpg-to-webp"
      ],
      [
        "Guide to file conversion",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "svg-to-png": {
    "slug": "svg-to-png",
    "title": "SVG to PNG – Rasterize at Chosen Dimensions | ZipDrop",
    "h1": "SVG to PNG",
    "intro": "Render supported SVG artwork into PNG with optional output dimensions and background color.",
    "meta": "Rasterize supported SVG artwork as a PNG with optional output dimensions and background colour. Check sharpness at the intended display size.",
    "input": "SVG",
    "output": "PNG",
    "settings": "Set optional output width, height and background color.",
    "limitations": "Rasterization creates a fixed pixel grid rather than editable vectors. External assets, fonts or unsupported SVG features can affect rendering.",
    "usecase": "Create a pixel-based copy of vector artwork for an upload or slide.",
    "steps": [
      "Choose the SVG and review required external resources.",
      "Set output width or height and optional background color.",
      "Convert and check sharpness at the intended display size."
    ],
    "faqs": [
      [
        "Will PNG remain a vector image?",
        "No. Rasterization turns vector artwork into pixels. Keep the SVG for later scaling or vector editing."
      ],
      [
        "How should I choose output resolution?",
        "Set pixel dimensions for the intended display or print use. Enlarging a small PNG later cannot restore vector sharpness."
      ],
      [
        "Why can the rendered font or artwork differ?",
        "Unavailable fonts, external resources and unsupported SVG features may alter the image or cause conversion failure."
      ],
      [
        "Can I choose a background color?",
        "Yes. The converter exposes an optional background-color field. Inspect alpha and the rendered background in the PNG."
      ]
    ],
    "links": [
      [
        "PNG to PDF",
        "/conversion/png-to-pdf"
      ],
      [
        "PNG to WebP",
        "/conversion/png-to-webp"
      ],
      [
        "Guide to file conversion",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "jpg-to-pdf": {
    "slug": "jpg-to-pdf",
    "title": "JPG to PDF Converter – Free, No Sign-Up",
    "h1": "JPG to PDF Converter",
    "intro": "Convert one JPG or JPEG image into a PDF. Start by choosing your photo, then set the paper size, orientation and margins before converting.",
    "meta": "Convert JPG images to PDF online for free. Add one photo, pick the page layout and download a single PDF. No account needed.",
    "input": "JPG, JPEG",
    "output": "PDF",
    "settings": "Choose A4, Letter, Legal, A3 or A5, portrait/landscape orientation and margin in points.",
    "limitations": "The photo remains image-based rather than searchable text. Page fitting can introduce margins or scaling.",
    "usecase": "Turn a photo of a document into a PDF for sharing.",
    "steps": [
      "Select the JPG or JPEG.",
      "Choose paper size, orientation and margin.",
      "Convert and inspect the image fit on the downloaded PDF page."
    ],
    "faqs": [
      [
        "Can I combine several JPGs here?",
        "This page accepts one selected image. Use Images to PDF for an ordered collection of supported images."
      ],
      [
        "Does the PDF make photographed text searchable?",
        "No OCR is promised. The image is placed on a PDF page rather than converted into selectable text."
      ],
      [
        "Why does the PDF have white space?",
        "Paper size, orientation, aspect ratio and margins affect how the image fits on the page."
      ],
      [
        "Can I edit the photo after converting it?",
        "Keep the source JPG for image editing. Placing it into a PDF does not reconstruct separate text or graphic objects."
      ]
    ],
    "links": [
      [
        "Images to PDF",
        "/conversion/images-to-pdf"
      ],
      [
        "PDF to JPG",
        "/conversion/pdf-to-jpg"
      ],
      [
        "Guide to file conversion",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "png-to-pdf": {
    "slug": "png-to-pdf",
    "title": "PNG to PDF – Choose Page Layout and Margins | ZipDrop",
    "h1": "PNG to PDF",
    "intro": "Place a PNG image into a PDF page with paper-size, orientation and margin controls.",
    "meta": "Convert a PNG image into a PDF with paper-size, orientation and margin controls. Inspect the page background and image placement before downloading.",
    "input": "PNG",
    "output": "PDF",
    "settings": "Choose A4, Letter, Legal, A3 or A5, portrait/landscape and margin in points.",
    "limitations": "PDF placement is image-based. Transparency and page background appearance should be checked in the result.",
    "usecase": "Package a graphic, diagram or screenshot into a PDF.",
    "steps": [
      "Upload the PNG you want to place on a page.",
      "Select page size, orientation and margin.",
      "Convert and inspect the image fit and page background."
    ],
    "faqs": [
      [
        "Can I convert a set of PNG images in order?",
        "Use Images to PDF for multiple files and ordering. This page works with one selected PNG."
      ],
      [
        "Will text in the PNG become selectable?",
        "No. The PNG remains an image; conversion does not perform OCR."
      ],
      [
        "Why is my image scaled on the PDF page?",
        "The chosen paper size, page orientation, margin and source aspect ratio determine how it fits."
      ],
      [
        "Should I check transparent regions?",
        "Yes. A PDF viewer's page background can affect appearance. Inspect the actual downloaded page rather than assuming transparency behaves like a standalone PNG."
      ]
    ],
    "links": [
      [
        "Images to PDF",
        "/conversion/images-to-pdf"
      ],
      [
        "PDF to PNG",
        "/conversion/pdf-to-png"
      ],
      [
        "Guide to file conversion",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "images-to-pdf": {
    "slug": "images-to-pdf",
    "title": "Images to PDF – Combine and Order Pictures | ZipDrop",
    "h1": "Images to PDF",
    "intro": "Arrange supported images in order and combine them into a PDF with page-layout settings.",
    "meta": "Arrange supported images in order and combine them into one PDF with page-layout controls. Review image fit and page order before downloading.",
    "input": "JPG, JPEG, PNG, WebP, SVG",
    "output": "PDF",
    "settings": "Reorder using Move up/down, remove unwanted files, and choose page size, orientation and margin in points.",
    "limitations": "Images remain image-based pages. Rendering SVG and supported image formats depends on the deployed converter; animated-frame preservation is not promised.",
    "usecase": "Assemble scans, receipts or a photo sequence as one document.",
    "steps": [
      "Add supported images and review the file list.",
      "Use Move up/down to set order, then choose page size, orientation and margin.",
      "Convert and inspect every PDF page before sharing."
    ],
    "faqs": [
      [
        "How do I control the page order?",
        "Use the file list's Move up and Move down controls before conversion. Review all pages after downloading."
      ],
      [
        "Can I mix image formats?",
        "The upload workflow accepts supported JPG/JPEG, PNG, WebP and SVG inputs. Processing can reject malformed or unsupported content."
      ],
      [
        "Does this recognize text in photographed pages?",
        "No OCR is promised. Images are placed into a PDF rather than turned into editable document text."
      ],
      [
        "Will every animation frame be included?",
        "No. This workflow does not promise animated-image preservation. Prepare the still images you need and check the output page count."
      ]
    ],
    "links": [
      [
        "JPG to PDF",
        "/conversion/jpg-to-pdf"
      ],
      [
        "PNG to PDF",
        "/conversion/png-to-pdf"
      ],
      [
        "Guide to file conversion",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "txt-to-pdf": {
    "slug": "txt-to-pdf",
    "title": "Text to PDF – Format a TXT Document Online | ZipDrop",
    "h1": "Text to PDF",
    "intro": "Turn a plain-text file into PDF pages with font, margin, alignment and page-number options.",
    "meta": "Convert a plain-text file to PDF with font, margin, alignment and page-number settings. Check wrapping, glyphs and page breaks in the downloaded result.",
    "input": "TXT",
    "output": "PDF",
    "settings": "Choose A4 or Letter, orientation, font family and size, alignment, margins in mm and optional page numbers.",
    "limitations": "TXT has no original rich formatting. Encoding, missing glyphs and font availability can affect output.",
    "usecase": "Prepare notes, logs or a plain-text draft as paginated PDF pages.",
    "steps": [
      "Choose the TXT file and open options if needed.",
      "Set page layout, typography and optional page numbers.",
      "Convert and inspect line wrapping, symbols and page breaks."
    ],
    "faqs": [
      [
        "Will this preserve Word-style formatting?",
        "TXT does not contain Word styles or embedded images. The PDF is formatted using this tool's selected settings."
      ],
      [
        "Why do some characters look different?",
        "The source encoding and available font glyphs affect rendering. Try an appropriate listed font and inspect non-Latin or special characters."
      ],
      [
        "Can I add page numbers?",
        "Yes. Enable the available page-number option before conversion."
      ],
      [
        "Can I adjust line wrapping and page layout?",
        "Font size, paper size, margins, alignment and orientation affect wrapping. Review the generated PDF pages after conversion."
      ]
    ],
    "links": [
      [
        "PDF to Text",
        "/conversion/pdf-to-txt"
      ],
      [
        "Word to PDF",
        "/conversion/word-to-pdf"
      ],
      [
        "Convert files without installing software",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "html-to-pdf": {
    "slug": "html-to-pdf",
    "title": "HTML to PDF Converter Online – Free",
    "h1": "HTML to PDF Converter Online",
    "intro": "Convert an uploaded HTML or HTM file into a PDF. Start by choosing your file, then adjust the page settings and download the converted document.",
    "meta": "Convert HTML to PDF online for free. Upload your HTML file and download a PDF. No account or software install needed. Fast and simple.",
    "input": "HTML, HTM",
    "output": "PDF",
    "settings": "Choose paper size, portrait/landscape, scale, margins in mm and whether to print backgrounds.",
    "limitations": "Print rendering may differ from a browser page. External resources, scripts and unsupported features may be unavailable or restricted.",
    "usecase": "Prepare a static HTML document for reading or distribution.",
    "steps": [
      "Upload the HTML document to convert.",
      "Set paper, orientation, margins, scale and background printing.",
      "Generate the PDF and review resource loading and pagination."
    ],
    "faqs": [
      [
        "Does this capture any website by URL?",
        "This page accepts an HTML file. It does not offer a general website-URL capture field."
      ],
      [
        "Why do images or fonts appear missing?",
        "HTML can reference resources that are unavailable or restricted in the conversion environment. Review the source dependencies and output."
      ],
      [
        "How do I include background colors?",
        "Use the Print background option. Check the PDF because print rendering and source styles can affect appearance."
      ],
      [
        "Will scripts and interactive controls work in the PDF?",
        "Do not expect web interactivity to survive in static PDF pages. The conversion is for a rendered document, not a live application."
      ]
    ],
    "links": [
      [
        "PDF to HTML",
        "/conversion/pdf-to-html"
      ],
      [
        "Word to HTML",
        "/conversion/word-to-html"
      ],
      [
        "Convert files without installing software",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "csv-to-excel": {
    "slug": "csv-to-excel",
    "title": "CSV to Excel – Set Delimiters and Encoding | ZipDrop",
    "h1": "CSV to Excel",
    "intro": "Import CSV rows into an XLSX workbook with encoding, delimiter and header options.",
    "meta": "Convert CSV rows into an XLSX workbook with encoding, delimiter and header options. Check columns and data types before editing the spreadsheet.",
    "input": "CSV",
    "output": "XLSX",
    "settings": "Choose encoding and delimiter or auto-detect; set sheet name, header handling and rows to skip.",
    "limitations": "CSV type inference can change leading zeros, dates or numeric-looking identifiers. CSV cannot supply missing workbook formatting.",
    "usecase": "Move delimited exports into a workbook for review.",
    "steps": [
      "Upload the CSV and open import options.",
      "Confirm encoding, delimiter, sheet name, header handling and skipped rows.",
      "Convert and review column boundaries and data types in the XLSX."
    ],
    "faqs": [
      [
        "Which delimiter should I choose?",
        "Choose the separator used in the source, such as comma, semicolon, tab, pipe or colon. Auto-detection is available but should be checked."
      ],
      [
        "Why are accented characters incorrect?",
        "The chosen encoding may not match the source CSV. Try the appropriate available encoding and compare names or symbols."
      ],
      [
        "Can I skip extra rows before the header?",
        "Yes. Set Skip Rows and the header option to match the structure of your source export."
      ],
      [
        "Will identifiers and dates always stay unchanged?",
        "Do not assume so. Inspect leading zeros, long numbers and date-like values because import type handling can change their representation."
      ]
    ],
    "links": [
      [
        "Excel to CSV",
        "/conversion/excel-to-csv"
      ],
      [
        "Excel to PDF",
        "/conversion/excel-to-pdf"
      ],
      [
        "Convert files without installing software",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  },
  "rtf-to-word": {
    "slug": "rtf-to-word",
    "title": "RTF to Word – Convert Rich Text to DOCX | ZipDrop",
    "h1": "RTF to Word",
    "intro": "Convert a supported Rich Text Format document into a DOCX for further document editing.",
    "meta": "Convert a supported RTF file into a DOCX document online. Review fonts, tables, images and layout after conversion before continuing in a Word editor.",
    "input": "RTF",
    "output": "DOCX",
    "settings": "Upload and convert; no advanced layout settings are exposed here.",
    "limitations": "RTF features, embedded objects and font availability can change the imported layout. Unsupported elements may not reconstruct fully.",
    "usecase": "Move an older rich-text document into a modern Word workflow.",
    "steps": [
      "Select the RTF document.",
      "Run conversion and download the DOCX.",
      "Open the result and review fonts, paragraphs, tables and embedded content."
    ],
    "faqs": [
      [
        "Will every RTF feature survive?",
        "Not necessarily. Complex styles, embedded objects and unsupported RTF features may render differently or be omitted by the conversion tooling."
      ],
      [
        "Is the result a plain-text file?",
        "No. The result is DOCX, which can hold supported rich document content. Use a text extraction workflow if plain text is your goal."
      ],
      [
        "Why did a font change in the DOCX?",
        "The conversion environment or viewer may not have the original font. Check substitutions and line breaks before sharing."
      ],
      [
        "Can I continue editing the converted document online?",
        "Yes. Open the resulting supported DOCX in the Word Editor, review compatibility warnings and save a separate copy."
      ]
    ],
    "links": [
      [
        "Word to PDF",
        "/conversion/word-to-pdf"
      ],
      [
        "Word to HTML",
        "/conversion/word-to-html"
      ],
      [
        "Convert files without installing software",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "All conversion tools",
        "/conversion"
      ]
    ]
  }
};
