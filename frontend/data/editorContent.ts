export interface EditorProduct {
  path: string; title: string; h1: string; description: string;
  launch: string; cta: string; name: string; intro: string;
  features: [string, string][]; steps: [string, string][];
  limitations: string; privacy: string; faqs: [string, string][]; links: [string, string][];
}
export const EDITOR_DIRECTORY = {
  "title": "Free Online PDF Editor and Word Editor | ZipDrop",
  "h1": "Online PDF and Word Editors",
  "description": "Edit PDFs directly, create and format Word documents, add text, images and annotations, and download your finished documents online without installing software."
};
export const EDITOR_DIRECTORY_FAQS = [
  {
    "question": "Can I edit a PDF without converting it to Word?",
    "answer": "Yes. Open PDF Editor to edit supported PDF text, add content or annotations and manage pages directly. PDF-to-DOCX conversion is a separate tool for creating a Word document."
  },
  {
    "question": "Can I create or edit a Word document without an account?",
    "answer": "Yes. Open Word Editor to start a document or import a supported file, format text, work with images and tables, and download your result without signing up."
  },
  {
    "question": "Which editor should I choose for my file?",
    "answer": "Choose PDF Editor to work directly on a supported PDF. Choose Word Editor for supported Word documents. Use PDF to Word only if you want to convert a PDF into a DOCX before editing it."
  },
  {
    "question": "Will every document look exactly like the original?",
    "answer": "No. Unsupported PDF fonts or content structures may block text editing, and complex Word layouts can render differently. Review compatibility messages and the downloaded result."
  },
  {
    "question": "Where are edits and recovery drafts processed?",
    "answer": "Native PDF and Word editing use browser-side workflows with local recovery storage. Some imports or exports require server conversion, and explicitly sharing an edited document uploads it."
  },
  {
    "question": "Can I save and print my edited documents?",
    "answer": "Yes. Use the available download and print controls. PDF Editor exports PDFs; Word Editor supports native DOCX and other available export workflows. Server-based conversions and rasterized redaction outputs have additional limitations."
  }
];
export const EDITOR_PRODUCTS: Record<"pdf" | "word", EditorProduct> = {
  "pdf": {
    "path": "/pdf-editor",
    "title": "Free Online PDF Editor – Edit PDF Files | ZipDrop",
    "h1": "Free Online PDF Editor",
    "description": "Edit supported PDF text, add images, highlight passages, annotate documents, insert signatures and organize PDF pages online without converting your PDF to Word.",
    "launch": "/editor?type=pdf",
    "cta": "Open PDF Editor",
    "name": "PDF Editor",
    "intro": "Update supported wording in a PDF, mark up a report or organize a document for sharing. Native PDF editing works on the PDF itself; converting a PDF into a Word document is a separate workflow.",
    "features": [
      [
        "Edit supported existing text",
        "Click an eligible text block to change its wording and formatting. Font, clipping and content-structure restrictions protect surrounding content."
      ],
      [
        "Add text and images",
        "Insert text or supported images, then move, resize or rotate them using the existing editing controls."
      ],
      [
        "Highlight and annotate",
        "Mark passages, draw freehand, add shapes and work with available comment annotations."
      ],
      [
        "Watermark and crop",
        "Add a watermark or adjust visible page boundaries. Cropping alone does not permanently remove hidden content."
      ],
      [
        "Sign and redact",
        "Insert a drawn or image signature. Redaction must be applied before export; it rebuilds the document as raster pages and can remove searchable text or interactive features."
      ],
      [
        "Organize pages and fill forms",
        "Reorder, rotate or manage pages and fill supported existing PDF form fields. Complex forms, XFA and some imported document features have limitations."
      ]
    ],
    "steps": [
      [
        "Open your PDF",
        "Open the native editor and use Open File to choose a supported PDF."
      ],
      [
        "Make supported edits",
        "Choose text, image, annotation, page or form controls and apply your changes."
      ],
      [
        "Review the result",
        "Check every changed page, any font substitution and warnings about document features."
      ],
      [
        "Download your PDF",
        "Use Download PDF to save your applied edits, then reopen the result for a final check."
      ]
    ],
    "limitations": "Scanned pages do not provide editable text without OCR, which this editor does not include. Unsupported fonts or complex text structures may block native replacement. Signatures inserted as drawings or images are not certificate-based digital signatures. Digitally signed or protected PDFs can restrict editing. Full form creation and perfect preservation of every PDF feature are not promised.",
    "privacy": "Native PDF editing and export run in your browser with self-hosted workers. Local browser storage can retain recovery drafts and document bytes. Explicitly choosing Share uploads the edited document; code expiry and local draft retention are separate.",
    "faqs": [
      [
        "Can I edit every text block in a PDF?",
        "No. Native replacement is limited to supported text structures and fonts. The editor explains unsupported blocks and may disclose font substitutions. It does not silently convert your PDF to Word or make every scanned page editable."
      ],
      [
        "Can I edit a scanned PDF?",
        "You can add content or annotations to supported pages, but scanned text is part of an image rather than selectable text. This editor does not include OCR."
      ],
      [
        "What is the difference between native editing and PDF to Word?",
        "Native editing modifies supported PDF content and exports a PDF. PDF to Word creates a DOCX, which can then be edited in the Word Editor. Choose that conversion only when you want a Word document."
      ],
      [
        "Are inserted signatures certificate-based digital signatures?",
        "No. Drawn or uploaded signature images are visible marks, not cryptographic certificates or identity verification. Existing digitally signed PDFs can be restricted to avoid invalidating their signatures."
      ],
      [
        "Does cropping remove confidential content?",
        "No. Cropping changes the visible page area. To remove content, use Redact and apply the redactions before export. Applied redaction rebuilds pages as raster images; review quality and the loss of searchable text or interactive features."
      ],
      [
        "Can I fill existing PDF forms?",
        "Yes, supported existing text, checkbox, radio, dropdown and list fields can be filled. Read-only fields and unsupported form structures may not work. XFA and complete form creation are not guaranteed."
      ],
      [
        "Will my PDF stay entirely on my device?",
        "Native editing and export are browser-side, but local recovery may retain document data on that browser. Explicit sharing uploads the edited file to ZipDrop. Server-based conversion tools are separate workflows."
      ],
      [
        "How do I save and check my edited PDF?",
        "Apply pending edits, use Download PDF and reopen the result. Review changed text, page order, annotations and any export warnings. Searchable text can be lost when a raster rebuild, such as applied redaction, is used."
      ]
    ],
    "links": [
      [
        "Merge PDFs",
        "/pdf/merge"
      ],
      [
        "Compress a PDF",
        "/compression/pdf"
      ],
      [
        "Edit a PDF in Word",
        "/pdf-tools/edit"
      ],
      [
        "Manage and edit PDF documents",
        "/blog/manage-and-edit-pdf-documents"
      ]
    ]
  },
  "word": {
    "path": "/word-editor",
    "title": "Free Online Word Editor – Edit DOCX Files | ZipDrop",
    "h1": "Free Online Word Editor",
    "description": "Create, open and edit Word documents online. Format text, insert images and tables, adjust page layouts and download your documents without installing software.",
    "launch": "/editor?type=word",
    "cta": "Open Word Editor",
    "name": "Word Editor",
    "intro": "Draft a letter, update an invoice or prepare a formatted handout without installing desktop Word. Start with a blank document or import a supported file, then review your formatting before sharing.",
    "features": [
      [
        "Create and open documents",
        "Start typing in a blank document or open a supported Word file. DOCX has a native import path; older or other document formats may require server conversion."
      ],
      [
        "Format text and paragraphs",
        "Choose fonts and sizes, bold or italic styles, alignment, spacing and supported list options. Some Word fonts use disclosed rendering substitutes."
      ],
      [
        "Work with tables and images",
        "Insert supported images, edit their size, crop and wrapping, and use table rows, columns, cell formatting and supported merging controls."
      ],
      [
        "Adjust layout and pagination",
        "Use page size, orientation, margins and supported section settings. Page cards, thumbnails and navigation follow the existing pagination engine."
      ],
      [
        "Recover recent work",
        "The editor autosaves document content and recovery data locally when browser storage is available. Recovery is not a substitute for downloading a copy."
      ],
      [
        "Export, print and download",
        "Download DOCX, TXT or HTML through available export controls, or print your edited document. PDF and other supported format conversions can use server processing."
      ]
    ],
    "steps": [
      [
        "Start or open a document",
        "Open the Word Editor to type in a blank document, or choose Open File for a supported input."
      ],
      [
        "Edit and format",
        "Adjust wording, fonts, paragraphs, lists, images or tables using the existing controls."
      ],
      [
        "Review pages",
        "Check pagination, margins, images and any compatibility warnings before exporting."
      ],
      [
        "Save a copy",
        "Download your document or use Print. Reopen exported files to check their formatting."
      ]
    ],
    "limitations": "The editor does not guarantee perfect Microsoft Word compatibility. Complex tables, sections, fields, image wrapping or unsupported imported elements may render differently. Spreadsheet and PowerPoint conversion tools do not turn this into a full Excel or PowerPoint editor.",
    "privacy": "Word document editing and local recovery use your browser. Recovery can retain original document bytes, formatting and drafts in browser storage. Opening formats that require conversion, requesting server-based exports or explicitly sharing a document can upload content.",
    "faqs": [
      [
        "Can I create a document without uploading a file?",
        "Yes. Open Word Editor to start with a blank editable document. If a previous active draft is restored, use the existing document controls to open or create the document you want."
      ],
      [
        "Which Word documents can I open?",
        "Supported DOCX files use native import. The existing workflow also accepts formats such as DOC and text-based documents, but some inputs require server conversion. Check displayed errors and compatibility warnings rather than assuming every Word feature is supported."
      ],
      [
        "Can I change fonts, paragraph formatting and lists?",
        "Yes. The editor provides font and size selection, common text styles, alignment, paragraph settings and lists. Original Word font names are retained where supported, while substitute fonts may be used for browser rendering."
      ],
      [
        "Can I edit images and tables?",
        "Yes. Supported image controls include resizing, cropping, rotation and wrapping. Tables support available row, column and cell operations. Complex merged or nested tables and page-spanning layouts can have limitations."
      ],
      [
        "Will pagination match Microsoft Word exactly?",
        "Not always. Font metrics, complex sections, tables and unsupported layout features can produce different page breaks. Check page layout in the editor and in your exported document."
      ],
      [
        "How does document recovery work?",
        "When browser storage is available, the editor saves recovery data locally for the active document. Refreshing can restore recent work, but blocked or cleared storage can prevent recovery. Download important work and clear drafts only when you no longer need them."
      ],
      [
        "Can I download, print or export to PDF?",
        "Use the existing Download and Print controls. DOCX export is native, and TXT or HTML are available for supported workflows. PDF and other format conversions may upload the generated document for server processing; review the result."
      ],
      [
        "Is this the same as converting a PDF to Word?",
        "No. Word Editor edits Word documents. PDF-to-Word conversion first creates a DOCX from a PDF and may change its layout. Use the native PDF Editor instead when you want to work directly on a PDF."
      ]
    ],
    "links": [
      [
        "Convert Word to PDF",
        "/conversion/word-to-pdf"
      ],
      [
        "Convert PDF to Word",
        "/conversion/pdf-to-word"
      ],
      [
        "Explore document tools",
        "/document-tools"
      ],
      [
        "Convert files without installing software",
        "/blog/convert-files-without-installing-software"
      ]
    ]
  }
};
