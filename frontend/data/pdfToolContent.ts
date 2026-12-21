export interface PdfToolContent {
 h1: string; title: string; meta: string; intro: string; steps: string[]; input: string; output: string; settings: string; usecase: string; limitations: string; processing: string; faqs: [string, string][]; links: [string, string][];
}

export const PDF_TOOL_CONTENT: Record<string, PdfToolContent> = {
  "/pdf/merge": {
    "h1": "Merge PDF",
    "title": "Merge PDF Files Online | ZipDrop",
    "meta": "Combine multiple PDF files into one document. Arrange the file order, merge your PDFs online and download a combined copy without an account.",
    "intro": "Combine two or more PDFs into a single document, keeping the files in the sequence you choose.",
    "steps": [
      "Add two to ten PDF files, each within the displayed 50 MB limit.",
      "Drag the file rows into the desired document order.",
      "Choose Merge PDF and download the combined document."
    ],
    "input": "Two to ten PDF files",
    "output": "One merged PDF",
    "settings": "Drag-to-reorder file list, remove files and add more PDFs before merging.",
    "usecase": "Joining reports, application attachments or scanned chapters into one file.",
    "limitations": "The merger combines documents rather than editing their text. Review bookmarks, forms and other interactive features in the result; preservation is not guaranteed.",
    "processing": "This tool uploads the selected PDF files to ZipDrop's backend for processing. Download and check the new output before replacing your original.",
    "faqs": [
      [
        "Can I change the order before merging?",
        "Yes. Drag the uploaded file rows into the required sequence. Each file's pages follow that document order."
      ],
      [
        "How many PDFs can I merge?",
        "The current tool accepts two to ten PDFs per merge, with a displayed limit of 50 MB per file. Processing resources can impose additional limits."
      ],
      [
        "Does merging make a PDF smaller?",
        "Merging joins documents. It does not offer a compression target, and the combined file may still need a separate compression step."
      ],
      [
        "Can I rearrange individual pages here?",
        "Use Organize PDF for individual page reordering, rotation or deletion. Merge PDF orders entire input files."
      ]
    ],
    "links": [
      [
        "Organize PDF pages",
        "/pdf/organize"
      ],
      [
        "Compress a PDF",
        "/compression/pdf"
      ],
      [
        "Guide to merging PDFs",
        "/blog/merge-multiple-pdf-files"
      ]
    ]
  },
  "/pdf/split": {
    "h1": "Split PDF",
    "title": "Split PDF Online by Ranges or Page Count | ZipDrop",
    "meta": "Split a PDF using visual dividers, manual page ranges, every N pages or one file per page. Review the outputs and download PDFs or a ZIP archive.",
    "intro": "Turn one PDF into smaller documents using page ranges, visual split dividers or a fixed number of pages per file.",
    "steps": [
      "Upload a PDF to load its page thumbnails.",
      "Choose By Page Ranges, Every N Pages or Every Page.",
      "In range mode, move the visual dividers or enter From and To ranges; check the output preview.",
      "Choose Split PDF and download the resulting PDF or ZIP."
    ],
    "input": "One PDF, up to the displayed 50 MB limit",
    "output": "One PDF or a ZIP containing multiple PDFs",
    "settings": "Visual split boundaries, editable manual ranges, a pages-per-file value and one-PDF-per-page mode.",
    "usecase": "Separating chapters, multi-document scans or report sections.",
    "limitations": "Manual ranges must be valid and non-overlapping. Pages omitted from the chosen ranges are not included in those output files; review coverage before downloading.",
    "processing": "This tool uploads the selected PDF files to ZipDrop's backend for processing. Download and check the new output before replacing your original.",
    "faqs": [
      [
        "How do visual split controls work?",
        "In By Page Ranges mode, dividers between thumbnails mark the boundaries of consecutive output documents. Move the dividers and review the displayed file and page coverage."
      ],
      [
        "Can I enter page ranges manually?",
        "Yes. Add or edit From and To ranges to switch to manual ranges. Use valid pages and avoid overlapping ranges."
      ],
      [
        "What does Every N Pages do?",
        "It creates consecutive groups with the selected number of pages. The last output can contain fewer pages when the total is not divisible by that number."
      ],
      [
        "Why is the download a ZIP?",
        "A split that creates several PDFs is packaged as a ZIP. A single resulting document can be returned as a PDF."
      ]
    ],
    "links": [
      [
        "Extract selected PDF pages",
        "/pdf-tools/extract"
      ],
      [
        "Merge PDF files",
        "/pdf/merge"
      ],
      [
        "Read the PDF editing guide",
        "/blog/edit-pdf-documents-online"
      ]
    ]
  },
  "/pdf/organize": {
    "h1": "Organize PDF Pages",
    "title": "Organize PDF Pages – Reorder, Rotate and Delete | ZipDrop",
    "meta": "Rearrange PDF pages with thumbnails, rotate individual pages and delete unwanted pages. Preview the arrangement and download a new organized PDF.",
    "intro": "Reorder, rotate and remove PDF pages using the thumbnail workspace, then create a new document from the arrangement.",
    "steps": [
      "Upload a PDF and wait for its thumbnails to load.",
      "Drag pages into order, or use the move controls.",
      "Rotate pages or remove unwanted pages; review the remaining sequence.",
      "Choose Organize PDF and download the new document."
    ],
    "input": "One PDF, up to the displayed 50 MB limit",
    "output": "One organized PDF",
    "settings": "Drag reordering, move left/right, clockwise or anticlockwise rotation, page selection, deletion and reset.",
    "usecase": "Putting scanned pages in order and correcting sideways pages in a report.",
    "limitations": "Keep at least one page. Page arrangement does not edit text; check document-level features such as bookmarks and forms after exporting.",
    "processing": "This tool uploads the selected PDF files to ZipDrop's backend for processing. Download and check the new output before replacing your original.",
    "faqs": [
      [
        "Can I reorder without dragging?",
        "Yes. Page controls include move-left and move-right actions alongside drag reordering."
      ],
      [
        "Can I rotate a single page?",
        "Yes. Use that page's clockwise or anticlockwise control; other pages keep their current arrangement."
      ],
      [
        "Does deleting here change my original PDF?",
        "No. The tool produces a new output based on the current arrangement. Keep your original until you have reviewed the download."
      ],
      [
        "Can I undo the arrangement before processing?",
        "Use the reset-changes control to restore the uploaded page arrangement, or replace the file to start again."
      ]
    ],
    "links": [
      [
        "Delete PDF pages",
        "/pdf-tools/delete-pages"
      ],
      [
        "Rotate PDF pages",
        "/pdf-tools/rotate"
      ],
      [
        "Read the PDF editing guide",
        "/blog/edit-pdf-documents-online"
      ]
    ]
  },
  "/pdf/protect": {
    "h1": "Protect PDF",
    "title": "Protect PDF with a Password – AES-256 or AES-128 | ZipDrop",
    "meta": "Add a PDF opening password or advisory printing, copying and editing restrictions. Choose AES-256 or AES-128 and download the server-processed PDF.",
    "intro": "Add a password to open a PDF, or configure permissions-only restrictions with a password and supported encryption options.",
    "steps": [
      "Upload a PDF you are authorized to modify.",
      "Choose Password to Open or Restrict Actions Only.",
      "Enter and confirm a password, select encryption and set applicable restrictions.",
      "Choose Protect PDF and download the protected copy."
    ],
    "input": "One non-empty PDF up to 50 MiB",
    "output": "One password-protected PDF",
    "settings": "AES-256 by default, AES-128 compatibility, matching password fields and printing/copying/editing restrictions in permissions-only mode.",
    "usecase": "Adding an opening password before distributing a document, or recording advisory usage permissions.",
    "limitations": "Permission restrictions depend on the PDF viewer and may be ignored. Digitally signed PDFs are rejected to avoid invalidating signatures. Keep your password separately.",
    "processing": "This tool uploads the selected PDF files to ZipDrop's backend for processing. Download and check the new output before replacing your original.",
    "faqs": [
      [
        "Which encryption options are available?",
        "AES-256 is the default and AES-128 is offered for compatibility. Select the option required by the recipient's PDF viewer."
      ],
      [
        "Does Restrict Actions Only require a password to open?",
        "No. That mode leaves the document openable while recording permissions for printing, copying and editing. Viewers may ignore these restrictions."
      ],
      [
        "What password limits apply?",
        "AES-256 accepts up to 127 UTF-8 bytes. AES-128 in this tool accepts up to 32 printable ASCII characters. Password and confirmation must match."
      ],
      [
        "Is protection processed only on my device?",
        "No. This tool sends the PDF and password to the backend to generate the protected output. It is separate from the client-side native PDF editor."
      ]
    ],
    "links": [
      [
        "Unlock a PDF with its password",
        "/pdf/unlock"
      ],
      [
        "Open the native PDF editor",
        "/pdf-editor"
      ],
      [
        "Read the PDF editing guide",
        "/blog/edit-pdf-documents-online"
      ]
    ]
  },
  "/pdf/unlock": {
    "h1": "Unlock PDF",
    "title": "Unlock PDF Using Its Known Password | ZipDrop",
    "meta": "Remove a PDF opening password using a known authorized password. Upload your document, enter its password and download an unlocked PDF copy.",
    "intro": "Create an unlocked copy of a PDF using a password you know and are authorized to use.",
    "steps": [
      "Upload the PDF you own or have permission to modify.",
      "Choose the appropriate authorized workflow and enter the required current password.",
      "Optionally add -unlocked to the output filename.",
      "Choose Unlock PDF and download the resulting PDF."
    ],
    "input": "One non-empty PDF up to 50 MiB",
    "output": "One PDF saved without password protection",
    "settings": "Current password with visibility toggle, authorized restriction-removal mode and optional -unlocked filename suffix.",
    "usecase": "Preparing a document for editing or reading without repeatedly entering its known password.",
    "limitations": "This is a known-password workflow, not password recovery. Wrong passwords, unsupported encryption, corrupted files and digitally signed PDFs can prevent processing.",
    "processing": "This tool uploads the selected PDF files to ZipDrop's backend for processing. Download and check the new output before replacing your original.",
    "faqs": [
      [
        "Can I unlock a PDF if I do not know its password?",
        "This tool does not recover forgotten passwords. Use the required known password and obtain authorization from the document owner."
      ],
      [
        "What if the password is rejected?",
        "Check the exact characters and confirm that the password belongs to this file. An unsupported or damaged PDF can also prevent processing."
      ],
      [
        "Will unlocking edit the PDF's visible text?",
        "Unlocking changes password protection rather than providing text editing. Review the output before continuing with another PDF tool."
      ],
      [
        "Why can a signed PDF be rejected?",
        "Rewriting a digitally signed PDF can invalidate its signature. The tool rejects signed documents rather than promising to preserve signature validity."
      ]
    ],
    "links": [
      [
        "Protect a PDF",
        "/pdf/protect"
      ],
      [
        "Edit a PDF directly",
        "/pdf-editor"
      ],
      [
        "Read the PDF editing guide",
        "/blog/edit-pdf-documents-online"
      ]
    ]
  },
  "/pdf-tools/delete-pages": {
    "h1": "Delete PDF Pages",
    "title": "Delete Pages from a PDF Online | ZipDrop",
    "meta": "Select unwanted PDF pages using thumbnails or page ranges, keep the remaining pages and download a new PDF processed directly in your browser.",
    "intro": "Remove selected pages from a PDF while keeping the remaining pages in their original order.",
    "steps": [
      "Upload a PDF to display its page thumbnails.",
      "Select unwanted pages, or enter page ranges such as 1-3, 7.",
      "Check that at least one page will remain.",
      "Choose Delete Selected Pages and download the new PDF."
    ],
    "input": "One PDF, up to the displayed 50 MB upload limit",
    "output": "One PDF containing the remaining pages",
    "settings": "Thumbnail selection and manual page ranges.",
    "usecase": "Removing covers, duplicate scans or irrelevant attachments.",
    "limitations": "Deleting every page is not supported. Rebuilding selected pages can change document-level structures; review forms, bookmarks and other interactive features.",
    "processing": "PDF processing for this tool runs in your browser. Opening the output in another viewer is recommended; choosing a separate sharing action can upload the result.",
    "faqs": [
      [
        "Do I select pages to keep or remove?",
        "Select the pages you want to remove. The output keeps all unselected pages in their existing order."
      ],
      [
        "Can I remove several ranges?",
        "Yes. Enter supported comma-separated page ranges or select individual thumbnails, then check the selection before processing."
      ],
      [
        "Can I delete every page?",
        "No. A valid output must retain at least one page, so the tool rejects an all-pages deletion."
      ],
      [
        "Does this redact information from retained pages?",
        "No. Page deletion removes whole pages from the output. It is not a tool for redacting content within a retained page."
      ]
    ],
    "links": [
      [
        "Extract pages instead",
        "/pdf-tools/extract"
      ],
      [
        "Rearrange PDF pages",
        "/pdf/organize"
      ],
      [
        "Read the PDF editing guide",
        "/blog/edit-pdf-documents-online"
      ]
    ]
  },
  "/pdf-tools/extract": {
    "h1": "Extract PDF Pages",
    "title": "Extract PDF Pages to a PDF or ZIP | ZipDrop",
    "meta": "Choose PDF pages by thumbnail or range, then download one combined PDF or a ZIP of separate page PDFs. Extraction runs in your browser.",
    "intro": "Copy selected pages into a new PDF, or download a ZIP with a separate PDF for each selected page.",
    "steps": [
      "Upload a PDF and review the thumbnails.",
      "Select pages or enter the required page ranges.",
      "Choose Single PDF or Separate PDFs (ZIP).",
      "Choose Extract Pages and download the output."
    ],
    "input": "One PDF, up to the displayed 50 MB upload limit",
    "output": "One combined PDF or a ZIP of individual page PDFs",
    "settings": "Page ranges, thumbnail selection and combined/separate output selection.",
    "usecase": "Sending only relevant report pages or separating individual scanned records.",
    "limitations": "At least one page must be selected. Page copying does not guarantee preservation of document-wide bookmarks, forms or other features.",
    "processing": "PDF processing for this tool runs in your browser. Opening the output in another viewer is recommended; choosing a separate sharing action can upload the result.",
    "faqs": [
      [
        "What is the difference between the output formats?",
        "Single PDF puts the selected pages into one document. Separate PDFs (ZIP) creates a one-page PDF for each selection and packages those PDFs in an archive."
      ],
      [
        "Does extraction delete pages from my original?",
        "No. It creates new output from selected pages. Your original file is not overwritten."
      ],
      [
        "Can I extract nonconsecutive pages?",
        "Yes. Select their thumbnails or enter supported separate ranges in the page-range control."
      ],
      [
        "Does extraction convert scans into selectable text?",
        "No. It copies PDF pages and does not run OCR. Text present only as an image remains an image."
      ]
    ],
    "links": [
      [
        "Split a PDF",
        "/pdf/split"
      ],
      [
        "Delete unwanted pages",
        "/pdf-tools/delete-pages"
      ],
      [
        "Read the PDF editing guide",
        "/blog/edit-pdf-documents-online"
      ]
    ]
  },
  "/pdf-tools/rotate": {
    "h1": "Rotate PDF Pages",
    "title": "Rotate PDF Pages Online – 90, 180 or 270 Degrees | ZipDrop",
    "meta": "Rotate individual PDF pages or the whole document in 90-degree steps. Review the thumbnails and download a rotated PDF directly from your browser.",
    "intro": "Correct sideways or upside-down PDF pages without converting the document into page images.",
    "steps": [
      "Upload a PDF to view its orientation.",
      "Select particular pages, or leave selection empty to apply to all pages.",
      "Use the rotation controls and review the thumbnails.",
      "Choose Rotate PDF and download the rotated document."
    ],
    "input": "One PDF, up to the displayed 50 MB upload limit",
    "output": "One PDF with updated page rotations",
    "settings": "Individual page rotation, clockwise/anticlockwise controls and 90°, 180° or 270° rotation states.",
    "usecase": "Correcting mixed-orientation scans before reading, printing or sharing.",
    "limitations": "Rotation changes the page's viewing orientation; it does not straighten a skewed scan or edit text. Review the exported PDF in your viewer.",
    "processing": "PDF processing for this tool runs in your browser. Opening the output in another viewer is recommended; choosing a separate sharing action can upload the result.",
    "faqs": [
      [
        "Can I rotate only one page?",
        "Yes. Select that page or use its page control. Review the selected pages before applying the rotation."
      ],
      [
        "What happens if no page is selected?",
        "The rotation controls apply to all pages when selection is empty."
      ],
      [
        "Can I rotate by an arbitrary angle?",
        "This page-rotation tool uses quarter-turn steps: 90, 180 and 270 degrees. It does not offer scan deskewing."
      ],
      [
        "Does rotation turn text into an image?",
        "No. The operation updates PDF page rotation rather than rasterizing page content."
      ]
    ],
    "links": [
      [
        "Organize PDF pages",
        "/pdf/organize"
      ],
      [
        "Extract rotated pages",
        "/pdf-tools/extract"
      ],
      [
        "Read the PDF editing guide",
        "/blog/edit-pdf-documents-online"
      ]
    ]
  },
  "/pdf-tools/page-numbers": {
    "h1": "Add Page Numbers to PDF",
    "title": "Add Page Numbers to PDF – Position and Ranges | ZipDrop",
    "meta": "Number PDF pages with a chosen position, starting value, format, font size and colour. Apply numbering to all pages or a custom range in your browser.",
    "intro": "Add a new set of visible page numbers to every page or a selected range of a PDF.",
    "steps": [
      "Upload a PDF and choose All pages or Custom range.",
      "Select the number position and numbering format.",
      "Set the starting number, font size and colour; check the preview.",
      "Choose Add Page Numbers and download the numbered PDF."
    ],
    "input": "One PDF, up to the displayed 50 MB upload limit",
    "output": "One PDF with added page-number text",
    "settings": "Six positions, all/custom ranges, starting value, font size, colour and formats {n}, Page {n}, or Page {n} of {total}.",
    "usecase": "Numbering reports, handouts and assembled document packs.",
    "limitations": "Numbers are added rather than replacing existing ones. For a custom range, numbering advances across selected pages and {total} is the selected-page count; the preview can display the whole-file count.",
    "processing": "PDF processing for this tool runs in your browser. Opening the output in another viewer is recommended; choosing a separate sharing action can upload the result.",
    "faqs": [
      [
        "Can I skip the cover page?",
        "Yes. Choose Custom range and select the pages to number, leaving the cover out."
      ],
      [
        "What does the starting number control?",
        "It sets the first displayed number. The number then increases through the pages receiving new numbering."
      ],
      [
        "What does total mean for a custom range?",
        "In the exported result, {total} is the count of pages selected for numbering, rather than necessarily the entire PDF. Check the downloaded output when using a custom range."
      ],
      [
        "Does this remove old page numbers?",
        "No. New numbering is added to the page. Choose a position that avoids existing numbers and other important content."
      ]
    ],
    "links": [
      [
        "Merge documents before numbering",
        "/pdf/merge"
      ],
      [
        "Add a text watermark",
        "/pdf-tools/watermark"
      ],
      [
        "Read the PDF editing guide",
        "/blog/edit-pdf-documents-online"
      ]
    ]
  },
  "/pdf-tools/watermark": {
    "h1": "Add Watermark to PDF",
    "title": "Add a Text Watermark to PDF Online | ZipDrop",
    "meta": "Add repeating text watermarks to PDF pages. Choose opacity, angle, spacing and all-page or custom-range output, then review the downloaded PDF.",
    "intro": "Place repeated text across PDF pages with adjustable opacity, rotation and spacing.",
    "steps": [
      "Upload a PDF and enter the watermark text.",
      "Choose all pages or a custom range.",
      "Adjust opacity, angle and spacing; inspect the text preview.",
      "Choose Add Watermark to PDF and check the downloaded PDF."
    ],
    "input": "One PDF, up to the displayed 50 MB upload limit",
    "output": "One PDF with repeating text watermarks",
    "settings": "Text watermark, all/custom page ranges, opacity, angle and repeat spacing. The colour control changes the preview, but current PDF output uses grey.",
    "usecase": "Labelling draft documents or marking review copies.",
    "limitations": "This tool adds text, not an image logo. The PDF currently uses grey watermark text regardless of the preview colour control. Watermarks are not content redaction or access control.",
    "processing": "PDF processing for this tool runs in your browser. Opening the output in another viewer is recommended; choosing a separate sharing action can upload the result.",
    "faqs": [
      [
        "Can I upload a logo watermark here?",
        "This page currently supports text watermarks only. It does not provide a logo-upload watermark workflow."
      ],
      [
        "Can I watermark only selected pages?",
        "Yes. Choose Custom range and use the range field or thumbnails to select the pages receiving the watermark."
      ],
      [
        "Why does the downloaded colour differ from the preview?",
        "The current exporter draws grey watermark text. The colour setting affects the preview, so a selected preview colour is not yet applied to the PDF output."
      ],
      [
        "Can a watermark hide confidential text?",
        "No. A watermark adds visible text over page content; it does not remove underlying information or replace a redaction workflow."
      ]
    ],
    "links": [
      [
        "Add page numbers",
        "/pdf-tools/page-numbers"
      ],
      [
        "Open the native PDF editor",
        "/pdf-editor"
      ],
      [
        "Read the PDF editing guide",
        "/blog/edit-pdf-documents-online"
      ]
    ]
  },
  "/pdf-tools/edit": {
    "h1": "Edit a PDF in Word",
    "title": "Edit a PDF in Word – Convert to DOCX Online | ZipDrop",
    "meta": "Convert a PDF to DOCX and continue editing in ZipDrop's Word Editor. Review reconstructed formatting, or use the native PDF editor for direct PDF edits.",
    "intro": "Convert a PDF into a Word document and continue editing the generated DOCX in ZipDrop's Word Editor.",
    "steps": [
      "Upload the PDF you want to convert.",
      "Choose Open in Editor to generate a DOCX through server conversion.",
      "Open the generated document in the Word Editor and review its layout.",
      "Edit and download a copy in the supported output format."
    ],
    "input": "One PDF, up to the displayed 50 MB upload limit",
    "output": "A generated DOCX that can be opened in Word Editor",
    "settings": "Whole-document PDF-to-DOCX conversion and the generated-file handoff to Word Editor; this page does not select PDF pages for editing.",
    "usecase": "Reworking PDF content as a Word document when reconstruction is acceptable.",
    "limitations": "This workflow converts the document; it does not directly replace native PDF text. Complex layouts, tables, fonts and scans can produce imperfect or noneditable results. No OCR is offered by this page.",
    "processing": "This tool uploads the selected PDF files to ZipDrop's backend for processing. Download and check the new output before replacing your original. The Word Editor can retain recovery drafts in local browser storage.",
    "faqs": [
      [
        "Is this the native PDF editor?",
        "No. This page converts PDF to DOCX and opens the generated Word document. Use the native PDF editor for supported direct PDF edits."
      ],
      [
        "Do I select individual pages before editing?",
        "No. This page converts the uploaded document. Page-selection instructions belong to other PDF tools and are not part of this workflow."
      ],
      [
        "Will the converted document look identical?",
        "Not necessarily. PDF-to-Word reconstruction can change line breaks, tables, fonts and positioning. Review the generated Word document before relying on it."
      ],
      [
        "Can this make a scanned PDF editable?",
        "This page does not offer OCR. Image-only source pages may remain images or produce limited editable content after conversion."
      ]
    ],
    "links": [
      [
        "Edit a PDF directly",
        "/pdf-editor"
      ],
      [
        "Choose PDF-to-Word conversion modes",
        "/conversion/pdf-to-word"
      ],
      [
        "Read the PDF editing guide",
        "/blog/edit-pdf-documents-online"
      ]
    ]
  }
};

