import { IMAGE_EDITOR_GUIDES } from "./imageEditorGuides";
export type BlogCategory =
  | "File Sharing"
  | "PDF Tools"
  | "Image Tools"
  | "Document Tools"
  | "File Conversion"
  | "Compression"
  | "Tips and Tutorials";

export type BlogPost = {
  slug: string;
  title: string;
  description: string;
  category: BlogCategory;
  readingTime: number;
  published?: string;
  modified?: string;
  /** Set for articles that are part of the current content expansion. */
  featured?: boolean;
};

export const BLOG_CATEGORIES: BlogCategory[] = [
  "File Sharing",
  "PDF Tools",
  "Image Tools",
  "Document Tools",
  "File Conversion",
  "Compression",
  "Tips and Tutorials",
];

export const BLOG_POSTS: BlogPost[] = [
  ...IMAGE_EDITOR_GUIDES.map(article => ({ slug: article.slug, title: article.title, description: article.description, category: "Image Tools" as const, readingTime: article.readingTime ?? 3, published: article.published, modified: article.modified })),
  {
    slug: "transfer-files-between-any-device",
    title: "Transfer Files Between Any Device",
    description: "Share photos, documents and folders between your phone and laptop using a four-character code.",
    category: "File Sharing",
    readingTime: 6,
    published: "2026-12-11",
    modified: "2026-12-11",
    featured: true,
  },
  {
    slug: "convert-files-without-installing-software",
    title: "Convert Files Without Installing Software",
    description: "Convert PDFs, Word documents and images into the formats you need.",
    category: "File Conversion",
    readingTime: 6,
    published: "2026-12-11",
    modified: "2026-12-11",
    featured: true,
  },
  {
    slug: "reduce-file-size-easily",
    title: "Reduce File Size Easily",
    description: "Compress PDFs and images to save storage space and make sharing easier.",
    category: "Compression",
    readingTime: 5,
    published: "2026-12-11",
    modified: "2026-12-11",
    featured: true,
  },
  {
    slug: "manage-and-edit-pdf-documents",
    title: "Manage and Edit PDF Documents",
    description: "Merge, split, rotate, protect and organize PDF pages online.",
    category: "PDF Tools",
    readingTime: 7,
    published: "2026-12-11",
    modified: "2026-12-11",
    featured: true,
  },
  {
    slug: "edit-images-like-a-pro",
    title: "Edit Images Like a Pro",
    description: "Crop, resize, remove backgrounds and enhance images directly in your browser.",
    category: "Image Tools",
    readingTime: 6,
    published: "2026-12-11",
    modified: "2026-12-11",
    featured: true,
  },
  {
    slug: "create-and-extract-zip-files",
    title: "Create and Extract ZIP Files",
    description: "Package multiple files into a ZIP archive or extract files without installing software.",
    category: "Compression",
    readingTime: 6,
    published: "2026-12-11",
    modified: "2026-12-11",
    featured: true,
  },
  {
    slug: "best-file-sharing-website",
    title: "Best Free File Sharing Websites in 2026",
    description:
      "A practical comparison of free file sharing websites, what each one is best at, and how to choose one for quick no-account transfers.",
    category: "File Sharing",
    readingTime: 7,
    published: "2026-06-19",
    modified: "2026-12-01",
    featured: true,
  },
  {
    slug: "share-files-without-email",
    title: "How to Share Files Without Email",
    description:
      "Move files between devices or people without sending an email attachment. Compare code-based sharing, links, cloud storage and messaging.",
    category: "File Sharing",
    readingTime: 6,
    published: "2026-12-01",
    modified: "2026-12-01",
    featured: true,
  },
  {
    slug: "phone-to-pc-file-transfer",
    title: "How to Transfer Files From Phone to PC",
    description:
      "Transfer photos, videos and documents from an Android phone or iPhone to a Windows or Mac computer, with or without a cable.",
    category: "Tips and Tutorials",
    readingTime: 7,
    published: "2026-06-26",
    modified: "2026-12-01",
    featured: true,
  },
  {
    slug: "snapdrop-alternative",
    title: "Best Snapdrop Alternatives in 2026",
    description:
      "Compare Snapdrop, PairDrop, LocalSend, ZipDrop and other ways to send files between devices, including when a local-network tool is the wrong choice.",
    category: "File Sharing",
    readingTime: 7,
    published: "2026-06-06",
    modified: "2026-12-01",
    featured: true,
  },
  {
    slug: "compress-pdf-without-losing-quality",
    title: "How to Compress a PDF Without Losing Quality",
    description:
      "Understand what PDF compression changes, how to choose the right level, and how to shrink a PDF while keeping text and images readable.",
    category: "Compression",
    readingTime: 6,
    published: "2026-12-01",
    modified: "2026-12-01",
    featured: true,
  },
  {
    slug: "send-large-files-online",
    title: "How to Send Large Files Without Registration",
    description:
      "Send large files online without creating an account. Compare code-based sharing, email, cloud links and local-network tools, with realistic size limits.",
    category: "File Sharing",
    readingTime: 6,
    published: "2026-06-14",
    modified: "2026-12-01",
    featured: true,
  },
  {
    slug: "convert-heic-to-jpg-online",
    title: "How to Convert HEIC to JPG Online",
    description:
      "Convert iPhone HEIC photos to JPG using built-in phone or computer tools or a browser converter, and learn how to keep file sizes sensible afterwards.",
    category: "File Conversion",
    readingTime: 6,
    published: "2026-12-01",
    modified: "2026-12-01",
    featured: true,
  },
  {
    slug: "merge-multiple-pdf-files",
    title: "How to Merge Multiple PDF Files Into One",
    description:
      "Combine several PDFs into a single document, put the pages in the right order, and avoid the quality and layout problems that can appear after merging.",
    category: "PDF Tools",
    readingTime: 6,
    published: "2026-12-01",
    modified: "2026-12-01",
    featured: true,
  },
  {
    slug: "share-text-files-between-devices",
    title: "How to Share Text Between Devices",
    description:
      "Send a link, code snippet, address or paragraph from your phone to a PC, tablet or another phone without messaging yourself.",
    category: "Tips and Tutorials",
    readingTime: 6,
    published: "2026-11-13",
    modified: "2026-12-01",
    featured: true,
  },
  {
    slug: "remove-image-background-free",
    title: "How to Remove an Image Background for Free",
    description:
      "Create a transparent PNG from a photo or product image with a free browser background remover, and learn when a manual edit is still needed.",
    category: "Image Tools",
    readingTime: 6,
    published: "2026-12-01",
    modified: "2026-12-01",
    featured: true,
  },
  {
    slug: "edit-pdf-documents-online",
    title: "How to Edit a PDF Document Online",
    description:
      "Edit text in a PDF in the browser, understand when a PDF can be edited directly and when it must be converted to Word first, and export a clean copy.",
    category: "Document Tools",
    readingTime: 6,
    published: "2026-12-01",
    modified: "2026-12-01",
    featured: true,
  },
  {
    slug: "web-file-transfer",
    title: "File Sharing Without Installing an App",
    description:
      "How browser-based file sharing works, when it beats desktop apps and AirDrop, and what to check before sending a file through a website.",
    category: "File Sharing",
    readingTime: 6,
    published: "2026-06-27",
    modified: "2026-12-01",
    featured: true,
  },
  {
    slug: "share-files-without-login",
    title: "How to Share Files Without Login or Registration",
    description:
      "Share files without creating an account, and understand what a no-login service can and cannot protect.",
    category: "File Sharing",
    readingTime: 3,
  },
  {
    slug: "how-to-share-files-between-phone-and-pc",
    title: "How to Share Files Between Phone and PC",
    description:
      "Step-by-step ways to move files between a phone and a computer without a cable, including browser-based code sharing.",
    category: "Tips and Tutorials",
    readingTime: 3,
  },
  {
    slug: "how-to-transfer-files-phone-to-laptop",
    title: "How to Transfer Files From Phone to Laptop Without USB",
    description:
      "A short guide to moving photos and documents from a phone to a laptop using the browser instead of a cable.",
    category: "Tips and Tutorials",
    readingTime: 3,
  },
  {
    slug: "online-clipboard",
    title: "Online Clipboard: Copy and Paste Between Devices",
    description:
      "How an online clipboard moves text and files between a phone and a computer, and how it differs from system clipboard sync.",
    category: "File Sharing",
    readingTime: 5,
  },
  {
    slug: "online-clipboard-alternatives",
    title: "Online Clipboard Alternatives Compared",
    description:
      "Compare online clipboard and text-sharing tools on files, expiry, login and editing.",
    category: "File Sharing",
    readingTime: 5,
  },
  {
    slug: "online-clipboard-without-login",
    title: "Online Clipboard Without Login",
    description:
      "Use a free online clipboard with no account, and know when a no-login text-sharing tool is the right choice.",
    category: "File Sharing",
    readingTime: 4,
  },
  {
    slug: "zipdrop-vs-online-clipboard",
    title: "ZipDrop vs Online Clipboard",
    description:
      "A factual side-by-side of two no-account tools for moving text and files between devices.",
    category: "File Sharing",
    readingTime: 4,
  },
  {
    slug: "airdrop-alternative",
    title: "Best AirDrop Alternative in 2026",
    description:
      "AirDrop alternatives for people who need to move files between different operating systems.",
    category: "File Sharing",
    readingTime: 3,
  },
  {
    slug: "airdrop-alternative-android",
    title: "Best AirDrop Alternative for Android",
    description:
      "How Android users can send files to iPhones, Macs and Windows PCs without an app store download.",
    category: "File Sharing",
    readingTime: 3,
  },
  {
    slug: "airdrop-alternative-windows",
    title: "Best AirDrop Alternative for Windows",
    description:
      "Ways to send files between Windows PCs and phones without relying on Apple-only features.",
    category: "File Sharing",
    readingTime: 3,
  },
  {
    slug: "android-file-transfer-windows",
    title: "Android File Transfer to Windows",
    description:
      "Move files from an Android phone to a Windows PC without cables or a cloud account.",
    category: "Tips and Tutorials",
    readingTime: 3,
  },
  {
    slug: "file-sharing-websites",
    title: "Best File Sharing Websites for Quick Transfers",
    description:
      "What to compare across file sharing websites, from account requirements to transfer limits.",
    category: "File Sharing",
    readingTime: 3,
  },
  {
    slug: "file-transfer-website",
    title: "Best File Transfer Website: What to Look For",
    description:
      "A checklist for choosing a file transfer website, including privacy, expiry and browser support.",
    category: "File Sharing",
    readingTime: 3,
  },
  {
    slug: "file-transfer-without-usb",
    title: "How to Transfer Files Without a USB Cable",
    description:
      "Wireless file transfer options for phones and computers, with the trade-offs of each.",
    category: "Tips and Tutorials",
    readingTime: 3,
  },
  {
    slug: "free-file-transfer-online",
    title: "Free File Transfer Online",
    description:
      "Use a free browser-based file transfer service with no registration and no software install.",
    category: "File Sharing",
    readingTime: 3,
  },
  {
    slug: "mobile-to-pc-file-transfer",
    title: "Mobile to PC File Transfer",
    description:
      "The fastest ways to send photos, videos and documents from a mobile device to a computer.",
    category: "Tips and Tutorials",
    readingTime: 3,
  },
  {
    slug: "send-files-online-free",
    title: "How to Send Files Online Free",
    description:
      "Send files online for free without an account, and choose the right method for the file size.",
    category: "File Sharing",
    readingTime: 3,
  },
  {
    slug: "send-files-via-link",
    title: "Send Files via Link vs a 4-Character Code",
    description:
      "The difference between sharing a download link and sharing a short code, and when each is easier.",
    category: "File Sharing",
    readingTime: 3,
  },
  {
    slug: "send-photos-from-phone-to-laptop",
    title: "How to Send Photos From Phone to Laptop",
    description:
      "Move full-quality photos from a phone to a laptop without messaging apps shrinking them.",
    category: "Tips and Tutorials",
    readingTime: 3,
  },
  {
    slug: "share-files-between-devices",
    title: "How to Share Files Between Devices",
    description:
      "Simple steps for moving files between phones, laptops and tablets using a short code.",
    category: "File Sharing",
    readingTime: 3,
  },
  {
    slug: "share-files-online",
    title: "How to Share Files Online",
    description:
      "Share files online between any devices with no registration and no software.",
    category: "File Sharing",
    readingTime: 3,
  },
  {
    slug: "share-large-files-online",
    title: "How to Share Large Files Without Compression",
    description:
      "Keep original file quality when sending large photos, videos and archives.",
    category: "File Sharing",
    readingTime: 3,
  },
  {
    slug: "transfer-files-android-to-pc",
    title: "How to Transfer Files From Android to PC",
    description:
      "Move files from an Android phone to a PC without cables or extra software.",
    category: "Tips and Tutorials",
    readingTime: 3,
  },
  {
    slug: "transfer-files-from-android-to-pc-wireless",
    title: "Android to PC Wirelessly Without Apps",
    description:
      "A browser-based way to move Android files to a PC over Wi-Fi or mobile data.",
    category: "Tips and Tutorials",
    readingTime: 3,
  },
  {
    slug: "transfer-files-from-phone-to-pc-wireless",
    title: "How to Transfer Files From Phone to PC Wirelessly",
    description:
      "Wireless phone-to-PC transfer options, including browser sharing with a four-character code.",
    category: "Tips and Tutorials",
    readingTime: 3,
  },
  {
    slug: "transfer-files-iphone-to-android",
    title: "How to Transfer Files From iPhone to Android",
    description:
      "Move photos, documents and videos from iPhone to Android without an Apple account.",
    category: "Tips and Tutorials",
    readingTime: 3,
  },
  {
    slug: "transfer-files-iphone-to-windows",
    title: "How to Transfer Files From iPhone to Windows",
    description:
      "Transfer iPhone photos and files to a Windows PC using the browser or built-in tools.",
    category: "Tips and Tutorials",
    readingTime: 3,
  },
  {
    slug: "transfer-files-online",
    title: "How to Transfer Files Online Fast",
    description:
      "A quick browser method for transferring files between devices, with no account required.",
    category: "File Sharing",
    readingTime: 3,
  },
  {
    slug: "upload-and-share-files",
    title: "Upload and Share Files Online",
    description:
      "Upload files once and retrieve them on another device with a short code.",
    category: "File Sharing",
    readingTime: 3,
  },
  {
    slug: "wetransfer-alternative",
    title: "Free WeTransfer Alternative",
    description:
      "A no-account alternative for quick file transfers when you do not need email delivery.",
    category: "File Sharing",
    readingTime: 3,
  },
  {
    slug: "convert-excel-to-pdf-keep-formatting",
    title: "Convert Excel to PDF Without Losing Formatting",
    description: "Learn how to turn XLS and XLSX spreadsheets into PDFs, review page breaks and keep charts, tables and formulas clear before you download.",
    category: "File Conversion",
    readingTime: 6,
    published: "2026-12-14",
    modified: "2026-12-14",
    featured: true,
  },
  {
    slug: "jpg-to-pdf-free-online",
    title: "How to Convert JPG to PDF Free Online",
    description: "Convert JPG images into a PDF online, choose the page layout that fits your files, and check orientation, margins and image order before download.",
    category: "File Conversion",
    readingTime: 6,
    published: "2026-12-14",
    modified: "2026-12-14",
    featured: true,
  },
  {
    slug: "compress-image-without-losing-quality",
    title: "Compress an Image Without Losing Quality",
    description: "Reduce an image file with ZipDrop, choose an output format and quality, then compare dimensions and detail before saving the result.",
    category: "Compression",
    readingTime: 6,
    published: "2026-12-14",
    modified: "2026-12-14",
    featured: true,
  },
  {
    slug: "edit-word-document-online-without-login",
    title: "Edit a Word Document Online Without Logging In",
    description: "Edit a Word document in your browser without an account: upload a DOCX, make changes, review the pages and download the edited file.",
    category: "Document Tools",
    readingTime: 6,
    published: "2026-12-14",
    modified: "2026-12-14",
    featured: true,
  },
  {
    slug: "open-docx-without-microsoft-word",
    title: "Open and Edit a DOCX File Without Word",
    description: "Open a DOCX file in a browser when Microsoft Word is unavailable, then edit, review formatting and export a copy for your next step.",
    category: "Document Tools",
    readingTime: 6,
    published: "2026-12-14",
    modified: "2026-12-14",
    featured: true,
  },
  {
    slug: "reduce-pdf-size-for-application-upload",
    title: "Reduce a PDF Size for Online Application Uploads",
    description: "Learn how to reduce a PDF for job, visa, university or tax portals while checking readability and the size limit set by the portal.",
    category: "Compression",
    readingTime: 6,
    published: "2026-12-14",
    modified: "2026-12-14",
    featured: true,
  },
  {
    slug: "view-file-metadata-online",
    title: "How to See a File's Metadata Online",
    description: "Inspect a file's metadata in your browser, review visible fields and export the report when you need a quick record of file details.",
    category: "Document Tools",
    readingTime: 5,
    published: "2026-12-14",
    modified: "2026-12-14",
    featured: true,
  },
];
