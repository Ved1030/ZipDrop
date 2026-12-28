import { Fragment } from "react";
import { IMAGE_EDITOR_GUIDE_CONTENT } from "@/data/imageEditorGuides";
import Link from "next/link";
import { Note, Table } from "./BlogArticleShared";
import { getGuideArticle } from "@/data/guideArticles";

export default function GuideArticleBody({ slug }: { slug: string }) {
  const photoGuide = IMAGE_EDITOR_GUIDE_CONTENT[slug];
  if (photoGuide) return <>{photoGuide.body.map(section => <Fragment key={section.heading}><h2>{section.heading}</h2>{section.paragraphs?.map(paragraph => <p key={paragraph}>{paragraph}</p>)}{section.steps && <ol>{section.steps.map(step => <li key={step}>{step}</li>)}</ol>}</Fragment>)}</>;
  switch (slug) {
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
    case "convert-excel-to-pdf-keep-formatting":
      return (
        <>
          <h2>Prepare the workbook</h2>
          <p>Before you upload, open the workbook and decide which sheets belong in the PDF. Check print areas, hidden columns and formulas that need to show their calculated values. A workbook with a clear print area is easier to review after conversion than one that contains several exploratory sheets. If you need to preserve a chart or a narrow table, note its intended page orientation first.</p>
          <p>Open <Link className="zd-blog-link" href="/conversion/excel-to-pdf">Convert Excel to PDF</Link> and choose the XLS or XLSX file. The upload card shows the selected filename before processing. Keep the source workbook available while you compare the result, because a PDF is a rendered copy rather than an editable spreadsheet.</p>
          <h2>Convert and review each sheet</h2>
          <ol>
            <li>Choose the spreadsheet in the upload area and wait for the file details to appear.</li>
            <li>Start the conversion using the action shown by the tool.</li>
            <li>Open the generated PDF and review the first page of every included sheet.</li>
            <li>Check headings, totals, chart labels and the order of the pages.</li>
          </ol>
          <p>Pay attention to wide worksheets. A column can move to a second page even when the cells themselves are unchanged. Look at the right edge of tables and the bottom of each page for clipped totals or a heading separated from its rows.</p>
          <h2>Fix layout differences</h2>
          <p>If the first result is not suitable, return to the workbook and adjust the print area or page orientation. Removing unused columns can be more effective than repeatedly changing the PDF. For long tables, repeat the header row in the workbook so the reader can identify columns on later pages. For charts, choose a layout that leaves enough room for legends and axis labels.</p>
          <p>Use the result as a review aid, not as proof that every spreadsheet feature mapped perfectly. Macros, external links and application-specific print settings may need a check in the original application. Keep notes about any sheet you intentionally left out so the recipient knows what the PDF contains.</p>
          <h2>Download the final PDF</h2>
          <p>When the pages look correct, download the PDF with a descriptive filename such as <em>quarterly-report.pdf</em>. Reopen the downloaded file in a PDF viewer and confirm the page count, searchable text and important values. Keep the XLS or XLSX source until the PDF has been accepted by its recipient.</p>
          <h2>What to do if the PDF is not right</h2>
          <ul>
            <li>If a column is clipped, reduce the print area or use landscape orientation in the workbook.</li>
            <li>If a sheet is missing, check whether it was hidden or outside the selected print range.</li>
            <li>If totals look wrong, recalculate the workbook before uploading it again.</li>
            <li>If the PDF viewer cannot select text, open the source and try the conversion again with the same visible values.</li>
          </ul>
        </>
      );
    case "jpg-to-pdf-free-online":
      return (
        <>
          <h2>Choose the images</h2>
          <p>Collect the JPG images that belong in the document and give them useful filenames before you begin. Filenames make the intended order easier to recognize when several pages look similar. Keep the original photos in their source folder so you can make another PDF with a different page arrangement later.</p>
          <p>Open <Link className="zd-blog-link" href="/conversion/jpg-to-pdf">Convert JPG to PDF</Link> and use the upload area. Confirm that the selected image is a JPG or JPEG and that the preview shows the correct orientation. If a photo contains a receipt, signature or small label, plan to inspect that region at full size in the generated PDF.</p>
          <h2>Set the page options</h2>
          <ol>
            <li>Choose the image or images in the file picker.</li>
            <li>Select a page size that leaves room around the image.</li>
            <li>Choose portrait or landscape to match the image orientation.</li>
            <li>Set a margin when the output needs space for printing or notes.</li>
            <li>Start conversion after checking the order shown in the tool.</li>
          </ol>
          <p>A portrait photo placed on a landscape page can leave large side bands, while a landscape photo on a portrait page can be reduced more than expected. Pick the orientation that gives the important part of the image the most room. Margins also affect the displayed image size, so keep them consistent when combining several pages.</p>
          <h2>Review the preview</h2>
          <p>Open the result and inspect every page, not only the first one. Look for rotation changes, stretched proportions, unexpected white space and order mistakes. Text inside a photographed form should remain legible at the zoom level your recipient will use. If the photos contain a series of receipts, compare the dates and totals with the originals.</p>
          <p>For a document that will be printed, compare the page edges and margins on paper or in a print preview. For a screen-only document, test the PDF on the phone or laptop where it will be read. A smaller page can be convenient, but the image still needs enough detail for its purpose.</p>
          <h2>Download and check the PDF</h2>
          <p>Download the generated PDF with a descriptive filename, then reopen it in another viewer. Confirm the page count, image order and orientation before sending it. Keep the JPG files until the recipient confirms that every page is present.</p>
          <h2>What to do if the result needs changes</h2>
          <ul>
            <li>If a page is sideways, correct the source image orientation or choose the matching page orientation.</li>
            <li>If an image looks stretched, return to the source and preserve its aspect ratio before converting.</li>
            <li>If an edge is missing, choose a larger page or a smaller margin.</li>
            <li>If the file is too large for its destination, review the image dimensions before making another PDF.</li>
          </ul>
        </>
      );
    case "compress-image-without-losing-quality":
      return (
        <>
          <h2>Inspect the source image</h2>
          <p>Start by checking the image dimensions, format and intended destination. A camera photo may contain far more pixels than a web form displays, while a logo may need transparency around its edges. Decide whether the result will be printed, shown on a screen or attached to a form; that choice guides the dimensions and format you should test.</p>
          <p>Open <Link className="zd-blog-link" href="/compression/compress-image">Compress an Image</Link> and select the source file. Keep the original available because compression creates a separate result. If the source contains small text, inspect that text after every meaningful quality change rather than judging the whole image from its thumbnail.</p>
          <h2>Choose a useful output</h2>
          <ol>
            <li>Upload the image and check that its filename and preview are correct.</li>
            <li>Choose the output format supported by the destination.</li>
            <li>Set the quality or target option offered by the tool.</li>
            <li>Process the image and compare its dimensions with the source.</li>
          </ol>
          <p>JPEG is usually a practical choice for photographs, PNG is useful when transparent edges or flat graphics matter, and WebP can be compact when the receiving service accepts it. Changing format can change colour edges and metadata, so review a representative crop rather than relying on the percentage reduction alone.</p>
          <h2>Compare detail and dimensions</h2>
          <p>View the result at 100% and inspect faces, hair, fine lines, text, gradients and sharp corners. Blocky areas around high-contrast edges indicate that the setting is too strong for the image. If the dimensions are much larger than the display area, resizing can remove unused pixels before the final compression step. Avoid repeatedly exporting a compressed file; return to the original for each new setting.</p>
          <p>Compare the output file size with the destination requirement, then check the actual MIME type and extension. A smaller file is useful only when the receiving form accepts it and the visible content remains clear. For an image that will be edited again, keep a full-resolution source outside the export folder.</p>
          <h2>Save a repeatable result</h2>
          <p>Download the result with a filename that records its purpose, such as <em>profile-photo-upload.webp</em>. Record the chosen format and quality if the same style will be needed for a group of images. Open the downloaded file independently before replacing any copy you already use.</p>
          <h2>What to do if the result looks worse</h2>
          <ul>
            <li>If text or edges are soft, raise quality or resize less aggressively.</li>
            <li>If transparency disappears, choose a format that supports it and check the export preview.</li>
            <li>If colours shift, compare the output in another viewer and try the source format again.</li>
            <li>If the output is larger, check its dimensions and metadata before choosing a different format.</li>
          </ul>
        </>
      );
    case "edit-word-document-online-without-login":
      return (
        <>
          <h2>Open the document</h2>
          <p>Keep the original DOCX in its current folder, then open <Link className="zd-blog-link" href="/word-editor">Edit a Word Document</Link>. Choose the file from the editor&apos;s Open File action and wait for the page canvas to finish laying out the document. The editor does not ask for an account before you begin.</p>
          <p>Start by checking the page count, headings and any tables that matter to the change. A quick visual comparison with the original helps you notice a missing image or a font substitution before you type. If the document is important, keep a downloaded source copy separate from the edited result.</p>
          <h2>Make focused edits</h2>
          <ol>
            <li>Click in the paragraph that needs a change and place the cursor where the new text belongs.</li>
            <li>Use the formatting toolbar for font, size, emphasis, alignment or list changes.</li>
            <li>Insert or select an image or table only when it belongs to the document.</li>
            <li>Use undo and redo to review a change before continuing.</li>
          </ol>
          <p>Short edits are easiest to verify. After inserting a sentence, check the next page for a heading that moved or a table that became too tall. The pagination canvas reflows as content changes, but complex Word features can render differently from the application that created the file.</p>
          <h2>Review pages and formatting</h2>
          <p>Read the edited paragraph at normal zoom and at 100%. Check line spacing, bullets, page breaks, images and table borders. Use the page thumbnails to inspect the first, middle and last pages. Pay special attention to headers, footers and fields because they can depend on the original document package.</p>
          <p>Before downloading, wait for the editor to show that the latest change is saved locally. If the workspace reports a compatibility note, read it and decide whether the recipient needs a different export format. Do not replace the original until the exported file opens correctly.</p>
          <h2>Download the edited copy</h2>
          <p>Use Download and choose DOCX when the recipient needs an editable document. Reopen the downloaded file in a compatible word processor and compare the changed paragraph, page count and key images. Keep both files until the review is complete.</p>
          <h2>What to do if a change does not look right</h2>
          <ul>
            <li>If text jumps to another page, remove extra spacing or add a deliberate page break.</li>
            <li>If a font is substituted, select a bundled alternative and review glyphs before exporting.</li>
            <li>If an image moves, select it and check its wrapping and anchor settings.</li>
            <li>If export loses a feature, retain the original DOCX and report the unsupported element before sharing the copy.</li>
          </ul>
        </>
      );
    case "open-docx-without-microsoft-word":
      return (
        <>
          <h2>Choose the DOCX</h2>
          <p>When Microsoft Word is not installed, open the ZipDrop <Link className="zd-blog-link" href="/word-editor">DOCX editor</Link> in a modern browser. Use Open File to choose the document, then wait for the page cards and thumbnails to appear. A larger screen is helpful for tables, but the editor can also be opened on a phone for a quick review.</p>
          <p>Keep the source file beside you while it loads. Compare the title, page count and first page with a preview from the sender so you know that the correct attachment is open. If the file is a template, avoid changing its original until you have decided which copy should become the working version.</p>
          <h2>Check the imported layout</h2>
          <ol>
            <li>Scroll through the page thumbnails from the first page to the last.</li>
            <li>Check headings, lists, tables and images at normal zoom.</li>
            <li>Open the document panel to review its filename and basic details.</li>
            <li>Note any compatibility message for an advanced Word feature.</li>
          </ol>
          <p>Most everyday text edits are straightforward, but a document can contain fields, unusual fonts, embedded objects or layout rules that a browser editor represents differently. Treat the imported view as a working copy and verify important figures and labels against the source.</p>
          <h2>Edit and recheck content</h2>
          <p>Click a paragraph to type, select text to change its style and use the image or table controls when the document needs a small visual correction. After each meaningful edit, inspect the following page because reflow can move a heading or split a table. Undo and redo are useful for comparing the before and after state without reopening the source.</p>
          <p>For a document that will be printed, check page size, margins and orientation before exporting. For a document that will be emailed, check that links, images and text remain visible at a normal viewer zoom. Keep notes about any feature that needs final checking in a desktop application.</p>
          <h2>Export a usable copy</h2>
          <p>Download the edited document as DOCX and open it in the application available to your recipient. Confirm that the changed text, page order and images are present. If you only needed to read the document, retain the source instead of downloading an unnecessary duplicate.</p>
          <h2>What to do if the file behaves differently</h2>
          <ul>
            <li>If the file will not open, ask the sender for a fresh DOCX rather than renaming another format.</li>
            <li>If fonts change, choose an available substitute and compare the line breaks before export.</li>
            <li>If a table crosses a page, review row heights and page breaks in the exported copy.</li>
            <li>If an advanced object is missing, keep the original and finish that part in a compatible desktop editor.</li>
          </ul>
        </>
      );
    case "reduce-pdf-size-for-application-upload":
      return (
        <>
          <h2>Check the portal requirement</h2>
          <p>Many application portals set size limits; check yours before changing the PDF. Job, visa, university and tax portals can publish different rules for file type, page count and maximum bytes. Read the current instructions for the exact application and keep a copy of the original PDF before processing.</p>
          <p>Open <Link className="zd-blog-link" href="/compression/pdf">Compress a PDF</Link> and choose a setting that matches the document. A text-heavy PDF, a scan and a PDF full of photographs respond differently, so the first result is a starting point rather than a universal answer.</p>
          <h2>Choose a starting PDF setting</h2>
          <ol>
            <li>Upload the original PDF and check the filename and source size.</li>
            <li>Choose the lightest available setting that could meet the portal requirement.</li>
            <li>Process the file and wait for the reported output size.</li>
            <li>Download the result as a separate application copy.</li>
          </ol>
          <p>Keep searchable text and visible detail as priorities. Read small labels, dates, signatures, tables and page numbers at 100% zoom. If the document contains colour-coded instructions or a seal, compare those areas with the original before deciding that the output is ready.</p>
          <h2>Inspect the output</h2>
          <p>Open the compressed PDF in another viewer and check the first, middle and final pages. Confirm that page count, orientation, links and selectable text still behave as expected. Look for blank pages, missing images or a scan that has become too soft. If a portal checks the exact bytes, compare the actual downloaded file rather than the number shown before download.</p>
          <p>When the first setting is not enough, return to the original PDF and try the next available level. Starting from the original avoids stacking artifacts from several exports. If the portal accepts a page range, remove pages that are not requested using a PDF page tool and then check the new file again.</p>
          <h2>Prepare the upload copy</h2>
          <p>Use a descriptive filename and keep the source in a separate folder. Before uploading, confirm the portal&apos;s current size, format and page rules one more time. After submission, retain the accepted copy and the original so you can answer a follow-up request without repeating the process.</p>
          <h2>What to do if the PDF is still too large</h2>
          <ul>
            <li>Try a stronger setting from the original and compare small text before accepting it.</li>
            <li>Remove pages the application does not request, then check the page count.</li>
            <li>Ask the portal owner whether another accepted format is available.</li>
            <li>If readability drops, submit a larger readable file rather than hiding essential details.</li>
          </ul>
        </>
      );
    case "view-file-metadata-online":
      return (
        <>
          <h2>Choose the metadata tool</h2>
          <p>When a file has an unclear origin or an unexpected format, begin with <Link className="zd-blog-link" href="/utility-tools/metadata">View File Metadata</Link>. Choose the file from the upload area and wait for the result panel. The tool processes the selected file in the browser and displays the fields supported by its format parser.</p>
          <p>Metadata is not the same as the visible document content. A PDF can show a title and page count while also carrying creator, timestamp or producer fields. An image may expose dimensions, orientation or camera information. Use the values as clues and confirm important facts with the source file.</p>
          <h2>Inspect the visible fields</h2>
          <ol>
            <li>Select one file and confirm its name and type before processing.</li>
            <li>Review the format, dimensions, timestamps and other fields shown in the table.</li>
            <li>Use the GPS or location option only when you understand the information it will reveal.</li>
            <li>Export the displayed report when you need a record for a support request or handoff.</li>
          </ol>
          <p>Different formats expose different information. A field that is present in one camera image may be absent from another, and a converted PDF may contain a new producer value instead of the source application&apos;s name. Missing data is not proof that the file has never contained it; it may simply not be available to the parser.</p>
          <h2>Interpret the result</h2>
          <p>Use timestamps to compare versions, dimensions to understand why an image is large and format details to choose a suitable converter. If you are preparing a file for a form, inspect the output after conversion rather than relying only on metadata. Keep the report with the file when another person needs to reproduce your decision.</p>
          <p>Metadata can also explain a surprising upload. A file extension may not match its detected type, or a photo may be rotated by an orientation tag rather than by changed pixels. Open the file in a viewer before changing it, and keep the original if you need to compare later.</p>
          <h2>Export a record when needed</h2>
          <p>Use the report action shown by the tool to download a JSON record of the visible fields. Give the report a descriptive name and keep it beside the source only when it is useful for your workflow. If the file will be shared, review the report first so you do not pass along details that the recipient does not need.</p>
          <h2>What to do if a field is missing</h2>
          <ul>
            <li>Confirm that the file type was detected correctly and try the original rather than a renamed copy.</li>
            <li>Open the file in its normal application to compare values that the browser parser cannot show.</li>
            <li>If a timestamp seems wrong, compare the file system timestamp with the embedded field.</li>
            <li>If you need to change metadata, use a format-specific tool and verify the visible document afterwards.</li>
          </ul>
        </>
      );
    default:
      {
        const article = getGuideArticle(slug);
        if (!article) return null;
        const category = article.category ?? "ZipDrop";
        const toolHref = article.category === "PDF Tools" ? "/pdf-tools"
          : article.category === "Image Tools" ? "/image-tools"
          : article.category === "Compression" ? "/compression"
          : article.category === "File Conversion" ? "/conversion"
          : article.category === "Document Tools" ? "/editor"
          : "/#share-receive";
        return (
          <>
            <h2>{article.sections[0]}</h2>
            <p>{article.intro} Open <Link className="zd-blog-link" href={toolHref}>{slug === "online-clipboard-alternatives" ? "ZipDrop text sharing" : category === "File Sharing" ? "ZipDrop sharing" : `ZipDrop ${category.toLowerCase()}`}</Link> and follow the controls shown for the current task.{slug === "best-file-sharing-website" && <> Visit the <Link className="zd-blog-link" href="/">ZipDrop homepage</Link> to explore the available tools.</>}{slug === "online-clipboard-alternatives" && <> Choose Share Text in the sharing card to enter your message.</>}</p>
            <h2>{article.sections[1]}</h2>
            <ol>
              <li>Keep the source file or text available and choose the matching ZipDrop workflow.</li>
              <li>Review the input, available settings and any displayed limits before processing.</li>
              <li>Run the task, then inspect the generated result rather than relying only on the status message.</li>
              <li>Download or copy the result only after checking the content and format you need.</li>
            </ol>
            <h2>{article.sections[2]}</h2>
            <p>Open the output in a suitable viewer and compare important content with the source. Check page count, dimensions, text, images, links, archive entries or transfer completion as appropriate for this guide.</p>
            <h2>{article.sections[3]}</h2>
            <ul>
              <li>If the input is rejected, confirm its format and use the linked category page for a compatible workflow.</li>
              <li>If the output is incomplete or changes layout, keep the original and try a less aggressive setting or another supported format.</li>
              <li>If a transfer or download stops, keep the sender available where the workflow requires it and retry from the original.</li>
              <li>If the task is not supported, do not rename the file to bypass validation; choose a tool that explicitly supports the format.</li>
            </ul>
            {slug === "free-file-transfer-online" && (
              <>
                <h2>Choose the right transfer method</h2>
                <p>
                  Start at the <Link className="zd-blog-link" href="/#share-receive">Share and Receive</Link> section. ZipDrop checks the combined size of your selection before it starts. There is no fixed file-count cap; transfer sizes depend on browser, device and network capabilities. A selection up to and including 1 GB uses temporary server storage, loses retrieval access after 15 minutes, and scheduled cleanup attempts removal separately. A larger selection uses a direct browser-to-browser WebRTC transfer, so the sender keeps the page open while the receiver connects.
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
                <p>Open ZipDrop on the second device, enter the code in the Receive card and select Receive. For server-stored shares, download the files before the 15-minute expiry. For a direct transfer, the sender must remain connected while the transfer is active.</p>
                  <Table head={["Selection", "What to expect"]} rows={[["Up to 1 GB", "Temporary server storage and a 15-minute access window."], ["Above 1 GB", "Direct browser-to-browser WebRTC while the sender remains connected."], ["Folders", "Relative paths are preserved for the receiver."],]} />
                <h2>Keep the transfer reliable</h2>
                <ul>
                  <li>Keep both tabs in the foreground when a large transfer is starting.</li>
                  <li>Avoid switching networks during the transfer, especially on mobile.</li>
                  <li>If a transfer is interrupted, start a fresh share rather than reusing an expired code.</li>
                </ul>
              </>
            )}
          </>
        );
      }
  }
}
