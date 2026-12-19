export type FaqSegment =
  | { type: "text"; text: string }
  | { type: "link"; text: string; href: string };

export interface HomeFaqItem {
  id: string;
  question: string;
  answer: FaqSegment[];
}

export const HOME_FAQS: HomeFaqItem[] = [
  {
    "id": "what-is-zipdrop",
    "question": "What is ZipDrop?",
    "answer": [
      {
        "type": "text",
        "text": "ZipDrop is a free browser-based platform for sharing files and text, editing PDF and Word documents, converting formats, compressing files and editing images. It also includes text tools and everyday utilities, without requiring an account."
      }
    ]
  },
  {
    "id": "is-zipdrop-free",
    "question": "Is ZipDrop free to use?",
    "answer": [
      {
        "type": "text",
        "text": "Yes. ZipDrop's available tools are free to use without payment or an account. Individual tools have file, format and processing limits, and results depend on the document or image."
      }
    ]
  },
  {
    "id": "account-or-app",
    "question": "Do I need an account or an app?",
    "answer": [
      {
        "type": "text",
        "text": "No. Open ZipDrop in a supported browser on your phone, tablet or computer. You can use the available tools without signing up or installing an app."
      }
    ]
  },
  {
    "id": "transfer-phone-to-laptop",
    "question": "How do I transfer files from my phone to my laptop?",
    "answer": [
      {
        "type": "text",
        "text": "Open ZipDrop on both devices. On your phone, select files or a folder and start sharing. Enter the resulting 4-character code on your laptop, select Receive and download the files. For direct transfers above 1 GB combined, keep both devices connected until completion."
      }
    ]
  },
  {
    "id": "share-with-code",
    "question": "How do I share files using a 4-character code?",
    "answer": [
      {
        "type": "text",
        "text": "Add files or folders in the "
      },
      {
        "type": "link",
        "text": "Share card",
        "href": "/#share-receive"
      },
      {
        "type": "text",
        "text": ", start sharing and send the displayed 4-character code to your recipient. They open ZipDrop, enter the code and select Receive. A selection up to 1 GB combined uses temporary server storage; larger selections use direct transfer."
      }
    ]
  },
  {
    "id": "share-text",
    "question": "Can I share text between devices?",
    "answer": [
      {
        "type": "text",
        "text": "Yes. Choose Share Text, type or paste your message or link, and start sharing. Enter the generated 4-character code on the receiving device to retrieve and copy the text. The text-sharing field accepts up to 50,000 characters."
      }
    ]
  },
  {
    "id": "files-larger-than-1gb",
    "question": "Can I send files larger than 1 GB?",
    "answer": [
      {
        "type": "text",
        "text": "Yes. Selections larger than 1 GB combined use direct browser-to-browser WebRTC transfer rather than uploading file contents to server storage. Keep the sending tab open and both devices connected until completion. Browser, device and network constraints can affect whether a transfer completes."
      }
    ]
  },
  {
    "id": "code-expiry",
    "question": "How long does my sharing code remain active?",
    "answer": [
      {
        "type": "text",
        "text": "Server-stored file and text shares expire 15 minutes after creation; use the displayed countdown to check the remaining time. Direct-transfer shares depend on the sender staying connected. Code expiry ends retrieval access and is separate from the scheduled cleanup of stored files."
      }
    ]
  },
  {
    "id": "share-access",
    "question": "Who can access my shared files?",
    "answer": [
      {
        "type": "text",
        "text": "Anyone possessing an active sharing code can retrieve the share through ZipDrop. No recipient account is required, so share the code only with your intended recipients and avoid posting it publicly."
      }
    ]
  },
  {
    "id": "end-to-end-encryption",
    "question": "Is ZipDrop end-to-end encrypted?",
    "answer": [
      {
        "type": "text",
        "text": "No. Standard server-stored file and text shares are not end-to-end encrypted. ZipDrop manages their storage encryption keys, and its server can decrypt the content for retrieval. Direct transfers use WebRTC transport encryption, which is a different sharing path."
      }
    ]
  },
  {
    "id": "native-pdf-editor",
    "question": "Can I edit a PDF without converting it to Word?",
    "answer": [
      {
        "type": "text",
        "text": "Yes. The "
      },
      {
        "type": "link",
        "text": "native PDF Editor",
        "href": "/editor?type=pdf"
      },
      {
        "type": "text",
        "text": " edits supported existing text and adds text, images and annotations directly to PDFs. It is separate from PDF-to-Word conversion. Some font and content structures cannot be edited, and scanned text requires OCR that this editor does not provide."
      }
    ]
  },
  {
    "id": "word-editor",
    "question": "Can I create and edit Word documents online?",
    "answer": [
      {
        "type": "text",
        "text": "Yes. Open the "
      },
      {
        "type": "link",
        "text": "Word Editor",
        "href": "/editor?type=word"
      },
      {
        "type": "text",
        "text": " to create a document or open a supported Word file. You can format text, add images and tables, and download a DOCX. Complex Word layouts and unsupported elements may not appear exactly as they do in desktop Word."
      }
    ]
  },
  {
    "id": "compression-targets",
    "question": "Can I compress PDFs and images to a specific size?",
    "answer": [
      {
        "type": "text",
        "text": "Yes. "
      },
      {
        "type": "link",
        "text": "PDF compression",
        "href": "/compression/pdf"
      },
      {
        "type": "text",
        "text": " and "
      },
      {
        "type": "link",
        "text": "image compression",
        "href": "/compression/compress-image"
      },
      {
        "type": "text",
        "text": " offer target-size options, but an exact size is not guaranteed. Results depend on the source content and quality settings. Check the actual downloaded size before uploading elsewhere. Further PDF target-priority compression requires consent and can reduce readability or selectable text."
      }
    ]
  },
  {
    "id": "image-tools",
    "question": "Can I crop, resize and edit images online?",
    "answer": [
      {
        "type": "text",
        "text": "Yes. Use the "
      },
      {
        "type": "link",
        "text": "image tools",
        "href": "/image-tools"
      },
      {
        "type": "text",
        "text": " to crop, resize, adjust and annotate supported images. Background removal is available as a separate tool and uploads the image for server processing; it is not entirely browser-local."
      }
    ]
  },
  {
    "id": "file-conversion",
    "question": "Does ZipDrop support file conversion?",
    "answer": [
      {
        "type": "text",
        "text": "Yes. The "
      },
      {
        "type": "link",
        "text": "conversion tools",
        "href": "/conversion"
      },
      {
        "type": "text",
        "text": " support PDF, Word, spreadsheet, presentation and image conversions. Choose the matching converter and check its supported input formats. Some conversions use server processing, and complex formatting may change in the result."
      }
    ]
  },
  {
    "id": "text-and-utility-tools",
    "question": "What text and utility tools are available?",
    "answer": [
      {
        "type": "link",
        "text": "Text tools",
        "href": "/text-tools"
      },
      {
        "type": "text",
        "text": " count words and characters, change case, format and sort text, remove duplicate lines, compare drafts and find or replace text. "
      },
      {
        "type": "link",
        "text": "Utility tools",
        "href": "/utility-tools"
      },
      {
        "type": "text",
        "text": " include QR codes, password generation, file checksums, file-type detection, metadata inspection and Base64 or URL encoding and decoding."
      }
    ]
  },
  {
    "id": "file-handling-and-retention",
    "question": "How does ZipDrop handle uploaded files?",
    "answer": [
      {
        "type": "text",
        "text": "It depends on the feature. Server-stored shares retain uploaded content for retrieval until the code expires; scheduled cleanup handles expired records and stored files, so expiry is not a promise of immediate physical deletion. Direct transfers do not upload file contents to server storage. Some tools process files in your browser, while background removal and some conversions upload them for server processing."
      }
    ]
  },
  {
    "id": "mobile-devices",
    "question": "Does ZipDrop work on mobile devices?",
    "answer": [
      {
        "type": "text",
        "text": "Yes. ZipDrop has responsive sharing, editing and tool interfaces for supported mobile browsers. You can select files, share text and use available tools on a phone or tablet. Large documents and direct transfers depend on your device's memory, browser support and network connection."
      }
    ]
  }
];

export function faqAnswerText(segments: FaqSegment[]): string {
  return segments.map((segment) => segment.text).join("").trim();
}
