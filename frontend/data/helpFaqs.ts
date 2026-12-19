export type HelpFaq = readonly [category: string, question: string, answer: string, link: { href: string; text: string }];

export const HELP_FAQS: readonly HelpFaq[] = [
  [
    "Getting Started",
    "Do I need an account or an app?",
    "No. Open ZipDrop in a supported browser without signing up or installing software. Choose a tool that accepts your input format.",
    {
      "href": "/#tool-categories",
      "text": "Explore the available tools."
    }
  ],
  [
    "Getting Started",
    "How do I choose the right tool?",
    "Start with the task: share a file, edit a document, convert its format or reduce its size. Each tool lists its supported formats and options.",
    {
      "href": "/#tool-categories",
      "text": "Choose from the tool categories."
    }
  ],
  [
    "File and Text Sharing",
    "How does file sharing work?",
    "Select files or folders, start sharing and give the recipient the 4-character code. They enter it on ZipDrop and select Receive. Up to 1 GB combined uses temporary server storage with a default 15-minute access window; larger selections use direct transfer.",
    {
      "href": "/#share-receive",
      "text": "Open Share and Receive."
    }
  ],
  [
    "File and Text Sharing",
    "Can I share more than one file or a folder?",
    "Yes. Add multiple files, folders or a mixture of both. ZipDrop keeps folder paths and uses the combined size to select server storage or direct transfer. Browser, device and network constraints still apply.",
    {
      "href": "/#share-receive",
      "text": "Select files or folders to share."
    }
  ],
  [
    "File and Text Sharing",
    "How can I share a message or link?",
    "Choose Share Text, type or paste your text and start sharing. Enter the resulting code on another device to retrieve and copy it. The text field accepts up to 50,000 characters.",
    {
      "href": "/#share-receive",
      "text": "Open the Share Text tab."
    }
  ],
  [
    "PDF Tools",
    "How do I merge, split or organize PDFs?",
    "Choose the matching PDF tool, add supported PDFs, select pages or their order and download the result. Keep your originals until you have checked the output.",
    {
      "href": "/pdf-tools",
      "text": "Browse PDF tools."
    }
  ],
  [
    "PDF Tools",
    "Can I protect or unlock a PDF?",
    "Use Protect PDF to add password protection, or Unlock PDF with a known authorized password. Incorrect passwords, unsupported encryption or signed documents can prevent processing. These tools do not recover unknown passwords.",
    {
      "href": "/pdf/protect",
      "text": "Open Protect PDF."
    }
  ],
  [
    "Word and PDF Editors",
    "Can I edit a PDF directly instead of converting it to DOCX?",
    "Yes. The native PDF Editor edits supported existing text and adds content or annotations directly to PDFs. PDF-to-Word is a separate conversion workflow.",
    {
      "href": "/editor?type=pdf",
      "text": "Open the native PDF Editor."
    }
  ],
  [
    "Word and PDF Editors",
    "Why is some existing PDF text not editable?",
    "Scanned pages contain images rather than selectable text, and some fonts, clipping or complex content structures cannot be replaced reliably. The editor explains unsupported blocks. It does not provide OCR.",
    {
      "href": "/editor?type=pdf",
      "text": "Check your PDF in the editor."
    }
  ],
  [
    "Word and PDF Editors",
    "How do I open and save a Word document?",
    "Open the Word Editor, create a document or use Open File, then edit and download a DOCX. Supported formatting, images and tables are retained, but complex Word layouts may differ from desktop Word.",
    {
      "href": "/editor?type=word",
      "text": "Open the Word Editor."
    }
  ],
  [
    "Image Tools",
    "How do I crop, resize or adjust an image?",
    "Open the matching image tool, select a supported image, adjust the crop, dimensions or available editing controls, and export the result. Keep the original if you want to try different settings.",
    {
      "href": "/image-tools/editor",
      "text": "Open the Image Editor."
    }
  ],
  [
    "Image Tools",
    "Does background removal happen only in my browser?",
    "No. Background removal uploads a supported JPG, PNG or WebP image for server processing. Check the preview before downloading the resulting transparent PNG.",
    {
      "href": "/image-tools/background-remover",
      "text": "Open Background Remover."
    }
  ],
  [
    "File Conversion",
    "Which file conversions are supported?",
    "Choose a converter for your source and destination formats, such as Word to PDF, Excel to PDF or JPG to PDF. Check the selected tool's format and size requirements; support differs between converters.",
    {
      "href": "/conversion",
      "text": "Browse file converters."
    }
  ],
  [
    "File Conversion",
    "How do I convert a PDF into an editable Word file?",
    "Use PDF to Word, upload a supported PDF and choose the available conversion mode. Editable mode reconstructs document content; Visual Fidelity aims to retain page appearance. Check the DOCX because complex layouts can change.",
    {
      "href": "/conversion/pdf-to-word",
      "text": "Convert PDF to Word."
    }
  ],
  [
    "Compression and ZIP Tools",
    "Can I choose a specific PDF or image size?",
    "Target-size options aim for your requested ceiling, with a preferred window up to 20 KB below it for PDFs. Exact targets are not guaranteed. Check actual output bytes; further PDF target-priority compression requires consent and can reduce readability or selectable text.",
    {
      "href": "/compression",
      "text": "Browse compression tools."
    }
  ],
  [
    "Compression and ZIP Tools",
    "How do I create or extract a ZIP archive?",
    "Use Create ZIP to package selected files or folders, or Extract ZIP to choose archive contents to save. Sharing an existing ZIP sends it as a file; it does not automatically extract its contents.",
    {
      "href": "/compression/create-zip",
      "text": "Open Create ZIP."
    }
  ],
  [
    "Text and Utility Tools",
    "Which text editing tasks can I do?",
    "Count words and characters, change case, format or sort lists, remove duplicate lines, compare drafts, or find and replace text. Text workspaces process the entered text in your browser.",
    {
      "href": "/text-tools",
      "text": "Browse text tools."
    }
  ],
  [
    "Text and Utility Tools",
    "What utilities are available, and do file QR codes upload files?",
    "Utilities include QR codes, password generation, checksums, metadata, file-type detection and encoding. A file QR uploads only when you request generation and encodes a sharing download URL. Anyone with it can retrieve the file while the share is active.",
    {
      "href": "/utility-tools",
      "text": "Browse utility tools."
    }
  ],
  [
    "Privacy and File Handling",
    "Who can retrieve a share, and is it end-to-end encrypted?",
    "Anyone possessing an active code can retrieve the share. Standard server-stored shares are not end-to-end encrypted: ZipDrop holds the storage encryption keys. Direct transfers use WebRTC transport encryption. Avoid sharing sensitive material.",
    {
      "href": "/privacy-policy",
      "text": "Read the Privacy Policy."
    }
  ],
  [
    "Privacy and File Handling",
    "Where are files processed and editor drafts stored?",
    "Some tools work in your browser; background removal and some conversions send files to servers. Stored shares expire by default after 15 minutes, with physical deletion handled separately by scheduled cleanup. Editors can retain drafts and document bytes in local browser storage for recovery.",
    {
      "href": "/privacy-policy",
      "text": "Read about file handling and local storage."
    }
  ],
  [
    "Troubleshooting",
    "What should I do if my sharing code has expired?",
    "Ask the sender to start a new share and provide the new code. Server-stored shares have a default 15-minute access window. A direct-transfer code also depends on the sender's active connection.",
    {
      "href": "/#share-receive",
      "text": "Start or receive a new share."
    }
  ],
  [
    "Troubleshooting",
    "What if an upload or direct transfer fails?",
    "Check both devices' connections and the displayed error. For large direct transfers, keep the sending tab open and both devices available until completion; a disconnection may require a new transfer. Storage or processing errors may require contacting support.",
    {
      "href": "/contact",
      "text": "Contact support with the error and steps."
    }
  ],
  [
    "Troubleshooting",
    "Why is a file format rejected or processing unsuccessful?",
    "Check the tool's supported formats and size limits. A renamed extension does not convert a file. Password protection, corruption or unsupported structures may also prevent processing; use a known password with Unlock PDF where applicable.",
    {
      "href": "/pdf/unlock",
      "text": "Open Unlock PDF for an encrypted PDF."
    }
  ],
  [
    "Troubleshooting",
    "What if compression still exceeds my upload limit?",
    "Check the actual output size and reported target status. Some content cannot meet a small ceiling while preserving quality. Keep the readable result or, for PDFs, explicitly authorize target-priority compression if you accept possible severe quality loss.",
    {
      "href": "/compression/pdf",
      "text": "Review PDF compression options."
    }
  ],
  [
    "Troubleshooting",
    "What if my download does not start or open?",
    "Wait for processing to finish, retry Download and check your browser's download controls and storage space. For shared files, confirm the code is still active and the sender is connected for direct transfer. Keep your original; report a repeated failure with the tool name and error.",
    {
      "href": "/contact",
      "text": "Contact support about a download failure."
    }
  ]
];

export function helpAnswerText([, , answer, link]: HelpFaq): string {
  return answer + " " + link.text;
}
