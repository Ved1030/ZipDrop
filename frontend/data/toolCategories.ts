import {
  RefreshCw,
  FileText,
  Image,
  Archive,
  Type,
  Wrench,
  PenTool,
  FileCode,
  FileSpreadsheet,
  Presentation,
  FileImage,
  FileText as FilePdf,
  Lock,
  Unlock,
  RotateCcw,
  Scissors,
  Plus,
  Minus,
  LayoutGrid,
  Edit,
  Zap,
  QrCode,
  Hash,
  Search,
  Eye,
  Key,
  Link2,
  Download,
  Settings,
  Archive as ArchiveIcon,
} from "lucide-react";
import { textRoot, textTools } from "@/config/textTools";
import { utilityRoot, utilityTools } from "@/config/utilityTools";

interface LucideIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  strokeWidth?: number | string;
  absoluteStrokeWidth?: boolean;
}

type LucideIcon = React.ForwardRefExoticComponent<
  Omit<LucideIconProps, "ref"> & React.RefAttributes<SVGSVGElement>
>;

export interface Tool {
  id: string;
  name: string;
  description: string;
  href: string;
  icon?: LucideIcon;
  iconColor?: string;
  available: boolean;
  comingSoon?: boolean;
}

export interface ToolGroup {
  title: string;
  tools: Tool[];
}

export interface ToolCategory {
  id: string;
  name: string;
  description: string;
  icon: LucideIcon;
  iconColor: string;
  iconBg: string;
  groups: ToolGroup[];
  viewAllHref: string;
  status: "completed" | "next" | "planned" | "available";
}

export const TOOL_CATEGORIES: ToolCategory[] = [
  {
    id: "conversion-tools",
    name: "Conversion Tools",
    description: "Convert between PDF, Word, Excel, PowerPoint, images and other formats.",
    icon: RefreshCw,
    iconColor: "var(--primary-teal)",
    iconBg: "var(--teal-light)",
    status: "completed",
    viewAllHref: "/conversion",
    groups: [
      {
        title: "PDF Conversions",
        tools: [
          { id: "pdf-to-word", name: "PDF to Word", description: "Convert PDF to editable DOCX with layout preservation", href: "/conversion/pdf-to-word", available: true, icon: FileText, iconColor: "#3189D5" },
          { id: "pdf-to-excel", name: "PDF to Excel", description: "Extract tables from PDF to XLSX spreadsheets", href: "/conversion/pdf-to-excel", available: true, icon: FileSpreadsheet, iconColor: "#269B62" },
          { id: "pdf-to-ppt", name: "PDF to PowerPoint", description: "Convert PDF pages to editable PPTX slides", href: "/conversion/pdf-to-ppt", available: true, icon: Presentation, iconColor: "#E57940" },
          { id: "pdf-to-jpg", name: "PDF to JPG", description: "Rasterize PDF pages to high-quality JPG images", href: "/conversion/pdf-to-jpg", available: true, icon: FileImage, iconColor: "#9152D4" },
          { id: "pdf-to-png", name: "PDF to PNG", description: "Rasterize PDF pages to PNG with transparency support", href: "/conversion/pdf-to-png", available: true, icon: FileImage, iconColor: "#9152D4" },
          { id: "pdf-to-txt", name: "PDF to Text", description: "Extract plain text from PDF documents", href: "/conversion/pdf-to-txt", available: true, icon: FileCode, iconColor: "#6686A5" },
          { id: "pdf-to-html", name: "PDF to HTML", description: "Convert PDF to structured HTML with layout preservation", href: "/conversion/pdf-to-html", available: true, icon: FileCode, iconColor: "#6686A5" },
          { id: "pdf-to-pdfa", name: "PDF to PDF/A", description: "Convert to archival PDF/A standard", href: "/conversion/pdf-to-pdfa", available: true, icon: FilePdf, iconColor: "#E45B55" },
        ],
      },
      {
        title: "Office to PDF",
        tools: [
          { id: "word-to-pdf", name: "Word to PDF", description: "Convert DOCX/DOC to PDF preserving formatting", href: "/conversion/word-to-pdf", available: true, icon: FilePdf, iconColor: "#E45B55" },
          { id: "excel-to-pdf", name: "Excel to PDF", description: "Convert XLSX/XLS to PDF with sheet fidelity", href: "/conversion/excel-to-pdf", available: true, icon: FilePdf, iconColor: "#E45B55" },
          { id: "ppt-to-pdf", name: "PowerPoint to PDF", description: "Convert PPTX/PPT to PDF preserving slides", href: "/conversion/ppt-to-pdf", available: true, icon: FilePdf, iconColor: "#E45B55" },
        ],
      },
      {
        title: "Office Document Conversions",
        tools: [
          { id: "word-to-txt", name: "Word to Text", description: "Extract plain text from Word documents", href: "/conversion/word-to-txt", available: true, icon: FileCode, iconColor: "#6686A5" },
          { id: "word-to-html", name: "Word to HTML", description: "Convert DOCX to clean HTML", href: "/conversion/word-to-html", available: true, icon: FileCode, iconColor: "#6686A5" },
          { id: "excel-to-csv", name: "Excel to CSV", description: "Convert spreadsheets to CSV format", href: "/conversion/excel-to-csv", available: true, icon: FileSpreadsheet, iconColor: "#269B62" },
        ],
      },
      {
        title: "Image Conversions",
        tools: [
          { id: "jpg-to-png", name: "JPG to PNG", description: "Convert JPG to lossless PNG with transparency", href: "/conversion/jpg-to-png", available: true, icon: FileImage, iconColor: "#9152D4" },
          { id: "png-to-jpg", name: "PNG to JPG", description: "Convert PNG to compressed JPG", href: "/conversion/png-to-jpg", available: true, icon: FileImage, iconColor: "#9152D4" },
          { id: "webp-to-jpg", name: "WEBP to JPG", description: "Convert WEBP to widely compatible JPG", href: "/conversion/webp-to-jpg", available: true, icon: FileImage, iconColor: "#9152D4" },
          { id: "jpg-to-webp", name: "JPG to WEBP", description: "Convert JPG to modern WEBP format", href: "/conversion/jpg-to-webp", available: true, icon: FileImage, iconColor: "#9152D4" },
          { id: "png-to-webp", name: "PNG to WEBP", description: "Convert PNG to WEBP with transparency", href: "/conversion/png-to-webp", available: true, icon: FileImage, iconColor: "#9152D4" },
          { id: "svg-to-png", name: "SVG to PNG", description: "Rasterize vector SVG to PNG", href: "/conversion/svg-to-png", available: true, icon: FileImage, iconColor: "#9152D4" },
          { id: "jpg-to-pdf", name: "JPG to PDF", description: "Convert JPG images to PDF documents", href: "/conversion/jpg-to-pdf", available: true, icon: FilePdf, iconColor: "#E45B55" },
          { id: "png-to-pdf", name: "PNG to PDF", description: "Convert PNG images to PDF documents", href: "/conversion/png-to-pdf", available: true, icon: FilePdf, iconColor: "#E45B55" },
          { id: "images-to-pdf", name: "Images to PDF", description: "Combine multiple images into a single PDF", href: "/conversion/images-to-pdf", available: true, icon: FilePdf, iconColor: "#E45B55" },
        ],
      },
      {
        title: "Other Conversions",
        tools: [
          { id: "txt-to-pdf", name: "Text to PDF", description: "Convert plain text files to PDF", href: "/conversion/txt-to-pdf", available: true, icon: FilePdf, iconColor: "#E45B55" },
          { id: "html-to-pdf", name: "HTML to PDF", description: "Convert HTML pages to PDF documents", href: "/conversion/html-to-pdf", available: true, icon: FilePdf, iconColor: "#E45B55" },
          { id: "csv-to-excel", name: "CSV to Excel", description: "Convert CSV data to XLSX spreadsheets", href: "/conversion/csv-to-excel", available: true, icon: FileSpreadsheet, iconColor: "#269B62" },
          { id: "rtf-to-word", name: "RTF to Word", description: "Convert Rich Text Format to DOCX", href: "/conversion/rtf-to-word", available: true, icon: FileText, iconColor: "#3189D5" },
        ],
      },
    ],
  },
  {
    id: "pdf-tools",
    name: "PDF Tools",
    description: "Merge, split, organize and compress PDFs, or convert PDF content to Word and images.",
    icon: FilePdf,
    iconColor: "#2696D6",
    iconBg: "var(--blue-light)",
    status: "next",
    viewAllHref: "/pdf-tools",
    groups: [
      {
        title: "Organize PDF",
        tools: [
          { id: "merge-pdf", name: "Merge PDF", description: "Combine multiple PDFs into one document", href: "/pdf/merge", available: true, icon: Plus, iconColor: "var(--primary-teal)" },
          { id: "split-pdf", name: "Split PDF", description: "Split PDF into separate files by page range or page count", href: "/pdf/split", available: true, icon: Scissors, iconColor: "#E45B55" },
          { id: "organize-pdf", name: "Organize PDF Pages", description: "Reorder, rotate, delete pages", href: "/pdf/organize", available: true, icon: LayoutGrid, iconColor: "#E45B55" },
          { id: "delete-pdf-pages", name: "Delete PDF Pages", description: "Remove unwanted pages from PDF", href: "/pdf-tools/delete-pages", available: true, icon: Minus, iconColor: "#E45B55" },
          { id: "extract-pdf-pages", name: "Extract PDF Pages", description: "Extract specific pages as new PDF", href: "/pdf-tools/extract", available: true, icon: Scissors, iconColor: "#E45B55" },
          { id: "rotate-pdf", name: "Rotate PDF", description: "Rotate PDF pages", href: "/pdf-tools/rotate", available: true, icon: RotateCcw, iconColor: "#E45B55" },
          { id: "add-page-numbers", name: "Add Page Numbers", description: "Add page numbers to PDF", href: "/pdf-tools/page-numbers", available: true, icon: Hash, iconColor: "#E45B55" },
          { id: "add-watermark", name: "Add Watermark", description: "Add repeated text watermark", href: "/pdf-tools/watermark", available: true, icon: Eye, iconColor: "#E45B55" },
        ],
      },
      {
        title: "Optimize PDF",
        tools: [
          { id: "compress-pdf", name: "Compress PDF", description: "Reduce PDF file size", href: "/compression/pdf", available: true, icon: Zap, iconColor: "#E45B55" },
        ],
      },
      {
        title: "Secure PDF",
        tools: [
          { id: "protect-pdf", name: "Protect PDF", description: "Add password protection to PDF", href: "/pdf/protect", available: true, icon: Lock, iconColor: "var(--primary-teal)" },
          { id: "unlock-pdf", name: "Unlock PDF", description: "Remove password from PDF", href: "/pdf/unlock", available: true, icon: Unlock, iconColor: "var(--primary-teal)" },
        ],
      },
      {
        title: "Edit and Convert PDF",
        tools: [
          { id: "edit-pdf", name: "Edit PDF", description: "Convert PDF to editable Word", href: "/pdf-tools/edit", available: true, icon: Edit, iconColor: "#E45B55" },
          { id: "pdf-to-word", name: "PDF to Word", description: "Convert PDF to editable DOCX", href: "/conversion/pdf-to-word", available: true, icon: FileText, iconColor: "#3189D5" },
          { id: "pdf-to-jpg", name: "PDF to JPG", description: "Convert PDF pages to JPG images", href: "/conversion/pdf-to-jpg", available: true, icon: FileImage, iconColor: "#9152D4" },
          { id: "pdf-to-png", name: "PDF to PNG", description: "Convert PDF pages to PNG images", href: "/conversion/pdf-to-png", available: true, icon: FileImage, iconColor: "#9152D4" },
        ],
      },
    ],
  },
  {
    id: "document-tools",
    name: "Document Tools",
    description: "Create, edit and process Word, Excel and PowerPoint documents.",
    icon: FileText,
    iconColor: "#25A85A",
    iconBg: "var(--green-light)",
    status: "planned",
    viewAllHref: "/document-tools",
    groups: [
      {
        title: "Word Documents",
        tools: [
          { id: "word-editor", name: "Word Editor", description: "Edit DOCX documents online", href: "/editor", available: true, icon: PenTool, iconColor: "#3189D5" },
          { id: "pdf-to-word", name: "PDF to Word", description: "Convert PDF to editable DOCX", href: "/conversion/pdf-to-word", available: true, icon: FileText, iconColor: "#3189D5" },
          { id: "word-to-pdf", name: "Word to PDF", description: "Convert DOCX to PDF", href: "/conversion/word-to-pdf", available: true, icon: FilePdf, iconColor: "#E45B55" },
          { id: "word-to-txt", name: "Word to Text", description: "Extract text from Word documents", href: "/conversion/word-to-txt", available: true, icon: FileCode, iconColor: "#6686A5" },
          { id: "word-to-html", name: "Word to HTML", description: "Convert DOCX to clean HTML", href: "/conversion/word-to-html", available: true, icon: FileCode, iconColor: "#6686A5" },
        ],
      },
      {
        title: "Spreadsheets",
        tools: [
          { id: "excel-to-csv", name: "Excel to CSV", description: "Convert spreadsheets to CSV", href: "/conversion/excel-to-csv", available: true, icon: FileSpreadsheet, iconColor: "#269B62" },
          { id: "csv-to-excel", name: "CSV to Excel", description: "Convert CSV data to XLSX", href: "/conversion/csv-to-excel", available: true, icon: FileSpreadsheet, iconColor: "#269B62" },
          { id: "excel-to-pdf", name: "Excel to PDF", description: "Convert spreadsheets to PDF", href: "/conversion/excel-to-pdf", available: true, icon: FilePdf, iconColor: "#E45B55" },
        ],
      },
      {
        title: "Presentations",
        tools: [
          { id: "ppt-to-pdf", name: "PowerPoint to PDF", description: "Convert PPTX to PDF", href: "/conversion/ppt-to-pdf", available: true, icon: FilePdf, iconColor: "#E45B55" },
        ],
      },
      {
        title: "Document Processing",
        tools: [
          { id: "rtf-to-docx", name: "RTF to Word", description: "Convert RTF to DOCX", href: "/conversion/rtf-to-word", available: true, icon: FileText, iconColor: "#3189D5" },
          { id: "txt-to-pdf", name: "Text to PDF", description: "Convert plain text to PDF", href: "/conversion/txt-to-pdf", available: true, icon: FilePdf, iconColor: "#E45B55" },
          { id: "html-to-pdf", name: "HTML to PDF", description: "Convert HTML pages to PDF", href: "/conversion/html-to-pdf", available: true, icon: FilePdf, iconColor: "#E45B55" },
        ],
      },
    ],
  },
  {
    id: "image-tools",
    name: "Image Tools",
    description: "Convert, compress and remove backgrounds from images.",
    icon: Image,
    iconColor: "#9347D5",
    iconBg: "var(--purple-light)",
    status: "available",
    viewAllHref: "/image-tools",
    groups: [
      {
        title: "Image Conversion",
        tools: [
          { id: "jpg-to-png", name: "JPG to PNG", description: "Convert JPG to lossless PNG", href: "/conversion/jpg-to-png", available: true, icon: FileImage, iconColor: "#9152D4" },
          { id: "png-to-jpg", name: "PNG to JPG", description: "Convert PNG to compressed JPG", href: "/conversion/png-to-jpg", available: true, icon: FileImage, iconColor: "#9152D4" },
          { id: "jpg-to-webp", name: "JPG to WEBP", description: "Convert JPG to modern WEBP", href: "/conversion/jpg-to-webp", available: true, icon: FileImage, iconColor: "#9152D4" },
          { id: "png-to-webp", name: "PNG to WEBP", description: "Convert PNG to WEBP with transparency", href: "/conversion/png-to-webp", available: true, icon: FileImage, iconColor: "#9152D4" },
          { id: "webp-to-jpg", name: "WEBP to JPG", description: "Convert WEBP to JPG", href: "/conversion/webp-to-jpg", available: true, icon: FileImage, iconColor: "#9152D4" },
          { id: "svg-to-png", name: "SVG to PNG", description: "Rasterize vector SVG to PNG", href: "/conversion/svg-to-png", available: true, icon: FileImage, iconColor: "#9152D4" },
          { id: "jpg-to-pdf", name: "JPG to PDF", description: "Convert JPG images to PDF", href: "/conversion/jpg-to-pdf", available: true, icon: FilePdf, iconColor: "#E45B55" },
          { id: "png-to-pdf", name: "PNG to PDF", description: "Convert PNG images to PDF", href: "/conversion/png-to-pdf", available: true, icon: FilePdf, iconColor: "#E45B55" },
          { id: "images-to-pdf", name: "Images to PDF", description: "Combine images into PDF", href: "/conversion/images-to-pdf", available: true, icon: FilePdf, iconColor: "#E45B55" },
        ],
      },
      {
        title: "Image Optimization",
        tools: [
          { id: "compress-jpg", name: "Compress JPG", description: "Reduce JPG file size", href: "/compression/jpg", available: true, icon: Zap, iconColor: "#9152D4" },
          { id: "compress-png", name: "Compress PNG", description: "Reduce PNG file size", href: "/compression/png", available: true, icon: Zap, iconColor: "#9152D4" },
          { id: "compress-webp", name: "Compress WEBP", description: "Reduce WEBP file size", href: "/compression/webp", available: true, icon: Zap, iconColor: "#9152D4" },
        ],
      },
{
          title: "Image Editing",
          tools: [
            { id: "resize-image", name: "Image Resizer", description: "Resize images to custom dimensions", href: "/image-tools/resize", available: true, icon: LayoutGrid, iconColor: "#9152D4" },
            { id: "crop-image", name: "Image Cropper", description: "Crop images precisely", href: "/image-tools/crop", available: true, icon: Scissors, iconColor: "#9152D4" },
            { id: "teeth-whitening", name: "Teeth Whitener", description: "Brush away yellow tones in a photo", href: "/image-tools/teeth-whitening", available: true, icon: Edit, iconColor: "var(--primary-teal)" },
            { id: "add-text-to-image", name: "Add Text to Image", description: "Add, move and scale captions on a photo", href: "/image-tools/add-text", available: true, icon: Type, iconColor: "var(--primary-teal)" },
            { id: "image-editor", name: "Image Editor", description: "Edit images online", href: "/image-tools/editor", available: true, icon: Edit, iconColor: "#9152D4" },
          ],
        },
      {
        title: "Background Tools",
        tools: [
          { id: "remove-background", name: "Background Remover", description: "Remove image backgrounds automatically", href: "/image-tools/background-remover", available: true, icon: Eye, iconColor: "#9152D4" },
        ],
      },
    ],
  },
  {
    id: "compression-tools",
    name: "Compression Tools",
    description: "Reduce PDF and image file sizes with adjustable quality.",
    icon: ArchiveIcon,
    iconColor: "#E58A35",
    iconBg: "var(--orange-light)",
    status: "available",
    viewAllHref: "/compression",
    groups: [
      {
        title: "PDF Compression",
        tools: [
          { id: "pdf", name: "Compress PDF", description: "Reduce PDF file size with 3 compression levels", href: "/compression/pdf", available: true, icon: FilePdf, iconColor: "#E45B55" },
        ],
      },
      {
        title: "Image Compression",
        tools: [
          { id: "jpg", name: "Compress JPG", description: "Adjustable quality with progressive option", href: "/compression/jpg", available: true, icon: Image, iconColor: "#9152D4" },
          { id: "png", name: "Compress PNG", description: "Lossless or optimized compression", href: "/compression/png", available: true, icon: Image, iconColor: "#9152D4" },
          { id: "webp", name: "Compress WEBP", description: "Lossy and lossless modes", href: "/compression/webp", available: true, icon: Image, iconColor: "#9152D4" },
        ],
      },
      {
        title: "Bulk Compression",
        tools: [
          { id: "bulk-images", name: "Bulk Image Compressor", description: "Multiple images → ZIP archive", href: "/compression/bulk-images", available: false, comingSoon: true, icon: Download, iconColor: "#25A85A" },
        ],
      },
      {
        title: "ZIP and Archives",
        tools: [
          { id: "create-zip", name: "Create ZIP", description: "Create ZIP archives from files and folders", href: "/compression/create-zip", available: true, icon: Archive, iconColor: "#E5A129" },
          { id: "extract-zip", name: "Extract ZIP", description: "Extract selected files while preserving folders", href: "/compression/extract-zip", available: true, icon: Archive, iconColor: "#E5A129" },
        ],
      },
    ],
  },
  {
    id: "text-tools",
    name: "Text Tools",
    description: "Analyze, format and compare text in your browser.",
    icon: Type,
    iconColor: "#368BD2",
    iconBg: "var(--blue-light)",
    status: "completed",
    viewAllHref: textRoot,
    groups: [...new Set(textTools.map((tool) => tool.category))].map((title) => ({
      title,
      tools: textTools.filter((tool) => tool.category === title).map((tool) => ({
        id: tool.id, name: tool.title, description: tool.description, href: tool.href,
        available: true, icon: title === "Text Analysis" ? Hash : title === "Text Formatting" ? Type : Search,
        iconColor: "#6686A5",
      })),
    })),
  },
  {
    id: "utility-tools",
    name: "Utility Tools",
    description: "Inspect files, create QR codes, encode data and generate passwords in your browser.",
    icon: Wrench,
    iconColor: "#8054C8",
    iconBg: "var(--purple-light)",
    status: "available",
    viewAllHref: utilityRoot,
    groups: [
      {
        title: "File Utilities",
        tools: [
          ...utilityTools.filter(({id})=>["file-hash","file-type-detector","metadata-viewer"].includes(id)).map(({id,title,description,href})=>
            ({id,name:title,description,href,available:true,icon:id==="file-hash"?Hash:id==="file-type-detector"?Search:Eye,iconColor:"var(--primary-teal)"})),
        ],
      },
      {
        title: "Generators",
        tools: [
          ...utilityTools.filter(({id}) => id==="password-generator"||id==="qr-generator").map(({id,title,description,href}) =>
            ({id,name:title,description,href,available:true,icon:id==="password-generator"?Key:QrCode,iconColor:"var(--primary-teal)"})),
        ],
      },
      {
        title: "Encoders and Decoders",
        tools: [
          ...utilityTools.filter(({id}) => id.startsWith("url-")||id.startsWith("base64-")).map(({id,title,description,href}) =>
            ({id,name:title,description,href,available:true,icon:id.startsWith("url") ? Link2 : FileCode,iconColor:"var(--primary-teal)"})),
        ],
      },
    ],
  },
  {
    id: "online-editor",
    name: "Online Editor",
    description: "Edit supported Word documents in the browser.",
    icon: PenTool,
    iconColor: "#22A765",
    iconBg: "var(--green-light)",
    status: "available",
    viewAllHref: "/editor",
    groups: [
      {
        title: "Document Editing",
        tools: [
          { id: "word-editor", name: "Word Editor", description: "Edit DOCX documents online with full formatting", href: "/editor", available: true, icon: PenTool, iconColor: "#3189D5" },
          { id: "edit-docx", name: "Edit DOCX", description: "Open and edit Word documents", href: "/editor", available: true, icon: FileText, iconColor: "#3189D5" },
        ],
      },
      {
        title: "PDF Editing",
        tools: [
          { id: "pdf-editor", name: "PDF Editor", description: "Convert PDF to editable Word", href: "/pdf-tools/edit", available: true, icon: FilePdf, iconColor: "#E45B55" },
          { id: "edit-pdf", name: "Edit PDF", description: "Open and edit PDF documents", href: "/pdf-tools/edit", available: true, icon: Edit, iconColor: "#E45B55" },
        ],
      },
      {
        title: "Document Viewing",
        tools: [
          { id: "document-viewer", name: "Document Viewer", description: "View documents without editing", href: "/editor", available: true, icon: Eye, iconColor: "#6686A5" },
        ],
      },
    ],
  },
];

export function getCategoryById(id: string): ToolCategory | undefined {
  return TOOL_CATEGORIES.find((cat) => cat.id === id);
}

export const DEFAULT_CATEGORY_ID = "conversion-tools";
