import Link from "next/link";
import { Note, Table } from "./BlogArticleShared";

export default function GuideArticleBody({ slug }: { slug: string }) {
  switch (slug) {
    case "transfer-files-between-any-device":
      return (
        <>
          <h2>Choose the right transfer method</h2>
          <p>
            Start at the <Link className="zd-blog-link" href="/#share-receive">Share and Receive</Link> section. ZipDrop checks the combined size of your selection before it starts. There is no fixed file-count or overall file-size limit beyond browser, device and network capabilities. A selection up to and including 1 GB uses temporary encrypted server storage, expires after 15 minutes and is then cleaned up. A larger selection uses a direct browser-to-browser WebRTC transfer, so the sender keeps the page open while the receiver connects.
          </p>
          <Note>Use a stable connection for large direct transfers. The receiver should keep the page open until every file is downloaded.</Note>
          <h2>Send files from the Share card</h2>
          <ol>
            <li>Choose files, choose a folder, or drag files and folders into the upload area.</li>
            <li>Review the file count, combined size and folder names. Add another selection if needed.</li>
            <li>Start sharing and wait for the four-character code to become active.</li>
            <li>Send the code to the person who will receive the files. Do not post it publicly.</li>
          </ol>
          <p>Folders retain their relative paths, so nested project folders stay organized when they are downloaded.</p>
          <h2>Receive files on another device</h2>
          <p>Open ZipDrop on the second device, select Receive and enter the code. For server-stored shares, download the files before the 15-minute expiry. For a direct transfer, the sender must remain connected and approve the connection while the transfer is active.</p>
            <Table head={["Selection", "What to expect"]} rows={[["Up to 1 GB", "Temporary encrypted storage and a 15-minute expiry."], ["Above 1 GB", "Direct browser-to-browser WebRTC while the sender remains connected."], ["Folders", "Relative paths are preserved for the receiver."],]} />
          <h2>Keep the transfer reliable</h2>
          <ul>
            <li>Keep both tabs in the foreground when a large transfer is starting.</li>
            <li>Avoid switching networks during the transfer, especially on mobile.</li>
            <li>If a transfer is interrupted, start a fresh share rather than reusing an expired code.</li>
          </ul>
        </>
      );
    case "convert-files-without-installing-software":
      return (
        <>
          <h2>Pick a converter</h2>
          <p>Open <Link className="zd-blog-link" href="/conversion">Conversion Tools</Link> and choose a tool based on the file you have and the format you need. ZipDrop also has dedicated PDF, document and image categories when the task involves more than a format change.</p>
          <h2>Upload and review your source</h2>
          <ol>
            <li>Open the converter on a modern browser.</li>
            <li>Drop the source file into the upload area or browse for it.</li>
            <li>Check the selected filename and any tool-specific options before starting.</li>
          </ol>
          <p>Keep the original file until you have checked the generated result. This is especially important for documents with fonts, tables or complex page layouts.</p>
          <h2>Check the converted result</h2>
          <p>Use the result section to download the generated file. Open it in the application you intend to use and check page order, text, images and filename. If the result is not suitable, try a more specific tool or a different source format.</p>
          <h2>Choose a suitable output format</h2>
          <ul>
            <li>Use PDF when the layout should remain fixed for sharing or printing.</li>
            <li>Use an editable document format when you need to revise text or tables.</li>
            <li>Use a web-friendly image format when the file is going into a website or app.</li>
          </ul>
          <Note>Conversion changes the file format; it does not guarantee that every application-specific feature will map perfectly between formats.</Note>
        </>
      );
    case "reduce-file-size-easily":
      return (
        <>
          <h2>Decide how much reduction you need</h2>
          <p>Before compressing, consider where the file will be used. A document for printing needs more detail than a preview sent through chat. Choose the lightest compression that still keeps the important text and images clear.</p>
          <h2>Compress a document</h2>
          <ol>
            <li>Open <Link className="zd-blog-link" href="/compression">Compression Tools</Link> and select the PDF or document compressor.</li>
            <li>Upload the source and choose the available quality or compression setting.</li>
            <li>Start processing and wait for the result card to report the new size.</li>
          </ol>
          <h2>Compress an image</h2>
          <p>For photographs, use a suitable image compressor and choose an output format supported by the destination. If the image also needs a different crop or dimensions, use the <Link className="zd-blog-link" href="/image-tools/editor">Image Editor</Link> first and export once at the intended size.</p>
          <h2>Check quality and file size</h2>
          <Table head={["Check", "Why it matters"]} rows={[["Text at 100%", "Small text can become difficult to read after aggressive compression."], ["Edges and gradients", "Compression artifacts are easiest to spot around sharp edges and smooth skies."], ["File metadata", "Some exports remove metadata; confirm that this is acceptable for your use case."],]} />
          <Note>Keep an untouched original for important documents and photographs. Compression is easiest to repeat when the source remains available.</Note>
        </>
      );
    case "manage-and-edit-pdf-documents":
      return (
        <>
          <h2>Start with a working copy</h2>
          <p>Keep the original PDF before making page-level changes. Open <Link className="zd-blog-link" href="/pdf-tools">PDF Tools</Link> and select the operation that matches your task, such as merge, extract, rotate or delete pages.</p>
          <h2>Organize pages</h2>
          <ol>
            <li>Upload the PDF and wait for the page thumbnails to load.</li>
            <li>Select individual pages or a range using the tool controls.</li>
            <li>Preview the proposed order or rotation before applying it.</li>
            <li>Download the generated PDF and confirm its page count.</li>
          </ol>
          <h2>Add page details</h2>
          <p>Use <Link className="zd-blog-link" href="/pdf-tools/page-numbers">Add Page Numbers</Link> for consistent numbering and <Link className="zd-blog-link" href="/pdf-tools/watermark">Add Watermark</Link> when a visible label is required. Check the position and contrast on a representative page before applying the change to the entire document.</p>
          <h2>Review and download the PDF</h2>
          <ul>
            <li>Open the output and check the first, middle and last pages.</li>
            <li>Confirm that page orientation and text remain correct.</li>
            <li>Use a descriptive filename so the revised copy is easy to identify.</li>
          </ul>
          <Note>For legal, financial or archival documents, compare the generated file with the original before replacing your source copy.</Note>
        </>
      );
    case "edit-images-like-a-pro":
      return (
        <>
          <h2>Choose the right image tool</h2>
          <p>Use the <Link className="zd-blog-link" href="/image-tools/editor">Image Editor</Link> for a combined workflow. Use <Link className="zd-blog-link" href="/image-tools/crop">Image Cropper</Link> for composition and <Link className="zd-blog-link" href="/image-tools/resize">Image Resizer</Link> when the main requirement is a precise output dimension.</p>
          <h2>Crop and compose</h2>
          <ol>
            <li>Upload the original image and choose a free or preset crop ratio.</li>
            <li>Drag the crop handles until the subject is framed correctly.</li>
            <li>Apply the crop only after checking the preview at the intended orientation.</li>
          </ol>
          <h2>Resize for the destination</h2>
          <p>Set the target width and height, and keep the aspect ratio locked unless the destination specifically requires a stretch. Resize after cropping so unused pixels do not increase processing time.</p>
          <h2>Enhance and export</h2>
          <p>Apply adjustments or a filter lightly, then compare the edited image with the original. Export JPEG for most photographs, PNG when transparency matters and WebP when the destination supports it. Keep the original immutable so you can make a different export later.</p>
          <Note>Large images can use substantial browser memory. Close unrelated tabs and export at the dimensions the destination actually needs.</Note>
        </>
      );
    case "create-and-extract-zip-files":
      return (
        <>
          <h2>Create an archive</h2>
          <p>Open <Link className="zd-blog-link" href="/compression/create-zip">Create ZIP</Link>, add files or folders and review the selection before starting. You can remove an item or add another selection without rebuilding the list.</p>
          <ol>
            <li>Choose a clear archive filename.</li>
            <li>Select Store for no compression, or a higher level when a smaller archive is more useful.</li>
            <li>Start the job and wait for the progress and final size to be reported.</li>
            <li>Download the ZIP and open it with your normal archive utility.</li>
          </ol>
          <h2>Keep folders organized</h2>
          <p>When a folder is selected, relative paths are written into the archive. This means nested folders can be restored without flattening filenames. Avoid adding sensitive temporary files that the recipient does not need.</p>
          <h2>Extract selected files</h2>
          <p>Use <Link className="zd-blog-link" href="/compression/extract-zip">Extract ZIP</Link> to inspect an archive before extracting it. Select individual entries or extract everything, then download the result with its folder structure preserved.</p>
          <h2>Check the archive safely</h2>
          <ul>
            <li>Use a descriptive filename and verify the downloaded file opens.</li>
            <li>Do not open an archive from an untrusted source without checking its contents.</li>
            <li>If the archive is empty, corrupted or password protected, follow the tool’s error message and use a compatible local utility when needed.</li>
          </ul>
          <Note>ZIP tools validate paths and archive entries before extraction. Keep the source archive until you have confirmed the extracted files.</Note>
        </>
      );
    default:
      return null;
  }
}
