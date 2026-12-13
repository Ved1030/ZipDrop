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
    id: "what-is-zipdrop",
    question: "What is ZipDrop?",
    answer: [
      { type: "text", text: "ZipDrop is a free browser-based " },
      { type: "link", text: "online file converter", href: "/conversion" },
      {
        type: "text",
        text: " and file-sharing tool at www.getzipdrop.com. Use it to transfer files from phone to laptop with a four-character code, convert PDFs and office documents, compress files, remove image backgrounds and edit documents — without an app or sign-up.",
      },
    ],
  },
  {
    id: "is-zipdrop-free",
    question: "Is ZipDrop free to use?",
    answer: [
      {
        type: "text",
        text: "Yes. All ZipDrop tools are free to use without payment or an account. You can convert, compress, merge, split and share files without signing up.",
      },
    ],
  },
  {
    id: "account-or-app",
    question: "Do I need to create an account?",
    answer: [
      {
        type: "text",
        text: "No. ZipDrop requires no account, login or app installation. Open the site in a modern browser on a supported phone, tablet or computer, and the available ",
      },
      { type: "link", text: "free online file tools", href: "/#share-receive" },
      { type: "text", text: " work directly from the page." },
    ],
  },
  {
    id: "transfer-phone-to-laptop",
    question: "How does four-character code file sharing work?",
    answer: [
      {
        type: "text",
        text: "Open ZipDrop on the sending device, add any number of files or folders, and share the four-character code. Selections up to 1 GB combined use temporary server storage, so the sender can close the site after upload and the recipient has 15 minutes to retrieve them. Larger selections use direct browser-to-browser WebRTC transfer, so the sender keeps the sharing tab open until the receiver finishes. There is no fixed file-count or overall file-size limit beyond browser, device and network capabilities.",
      },
    ],
  },
  {
    id: "can-i-transfer-files-between-phone-and-laptop",
    question: "Can I transfer files between my phone and laptop?",
    answer: [
      {
        type: "text",
        text: "Yes. Open ZipDrop on your phone, upload the files and note the 4-character code. On your laptop, open the same site, choose Receive, enter the code and download the files. Works across mobile data and different Wi-Fi networks.",
      },
    ],
  },
  {
    id: "pdf-to-word",
    question: "Can I convert PDF to Word using ZipDrop?",
    answer: [
      { type: "text", text: "Yes. Open the " },
      { type: "link", text: "PDF to Word converter", href: "/conversion/pdf-to-word" },
      {
        type: "text",
        text: ", upload a PDF, choose Editable or Visual Fidelity mode, then download the DOCX. Editable mode reconstructs text and tables for editing; Visual Fidelity mode keeps the page appearance closer to the original.",
      },
    ],
  },
  {
    id: "compress-pdf-target-size",
    question: "Can I compress PDF files under 100 KB or 200 KB?",
    answer: [
      { type: "text", text: "Yes. Use the " },
      { type: "link", text: "Compress PDF tool", href: "/compression/pdf" },
      { type: "text", text: " or the " },
      { type: "link", text: "Compress PDF Under 100KB page", href: "/compress-pdf-under-100kb" },
      {
        type: "text",
        text: ". Choose a 100 KB, 200 KB or 500 KB preset, upload your PDF, and ZipDrop will aim for a size at or near the target. The final size depends on the document, so a preset is not a guarantee for every file.",
      },
    ],
  },
  {
    id: "image-compression",
    question: "Can I compress JPG, PNG, and WEBP images?",
    answer: [
      { type: "text", text: "Yes. Use ZipDrop's online file compression for JPG, PNG and WEBP images. Open the " },
      { type: "link", text: "JPG compressor", href: "/compression/jpg" },
      { type: "text", text: ", " },
      { type: "link", text: "PNG compressor", href: "/compression/png" },
      { type: "text", text: " or " },
      { type: "link", text: "WEBP compressor", href: "/compression/webp" },
      { type: "text", text: ", adjust the quality setting, and download the smaller image." },
    ],
  },
  {
    id: "background-remover",
    question: "Can I remove an image background online?",
    answer: [
      { type: "text", text: "Yes. Upload a JPG, PNG or WEBP image to the " },
      { type: "link", text: "background remover", href: "/image-tools/background-remover" },
      {
        type: "text",
        text: " and download the result as a transparent PNG. It is useful for product photos, profile pictures and design work.",
      },
    ],
  },
  {
    id: "online-editors",
    question: "Can I edit PDF and Word documents online?",
    answer: [
      { type: "text", text: "Yes. Use the " },
      { type: "link", text: "Online Editor", href: "/editor" },
      {
        type: "text",
        text: " to edit supported Word (DOCX), PDF, TXT, Markdown and HTML documents in your browser with full formatting, images, tables, and track changes. No account required.",
      },
    ],
  },
  {
    id: "mobile-devices",
    question: "Does ZipDrop work on mobile devices?",
    answer: [
      {
        type: "text",
        text: "Yes. ZipDrop works in any modern mobile browser on Android and iOS. You can upload, convert, compress, share files, and edit documents directly from your phone.",
      },
    ],
  },
  {
    id: "file-handling-and-retention",
    question: "How does ZipDrop handle uploaded files?",
    answer: [
      {
        type: "text",
        text: "Server-stored shares expire 15 minutes after creation. Access ends at expiry, and scheduled cleanup deletes the stored files and their share records. Larger direct transfers do not upload file contents to server storage and remain active while the sender is connected. Uploads and downloads use HTTPS. Retained shares use server-managed AES-256-GCM encryption at rest, and ZipDrop holds the keys. Some tools run locally in your browser. For tools that upload files for processing, temporary server working files are cleaned up after the job. For removal requests, ",
      },
      { type: "link", text: "contact us", href: "/contact" },
      { type: "text", text: "." },
    ],
  },
];

export function faqAnswerText(segments: FaqSegment[]): string {
  return segments.map((segment) => segment.text).join("").trim();
}
