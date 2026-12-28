export interface MediaToolContent {
 h1: string; title: string; meta: string; intro: string; steps: string[]; input: string; output: string; settings: string; usecase: string; limitations: string; processing: string; faqs: [string, string][]; links: [string, string][]; category: string; categoryPath: string;
}
export interface MediaWorkspaceCopy { intro: string; notes: string[]; privacy: string[]; }
export const MEDIA_TOOL_CONTENT: Record<string, MediaToolContent> = {
  "/compression/pdf": {
    "h1": "Compress PDF",
    "title": "Compress PDF Online – Target Size or Quality | ZipDrop",
    "meta": "Reduce PDF size with Low, Recommended or High compression, or choose a target size. Review actual bytes and approve Target Priority only when needed.",
    "intro": "Reduce a PDF using a compression level or a requested size, with an optional Target Priority choice when a quality-preserving result is too large.",
    "steps": [
      "Upload a PDF within the displayed 100 MB limit.",
      "Choose Target File Size and a preset/custom KB value, or select a Compression Level.",
      "Compress and check the actual output. If offered, keep better quality or explicitly authorize Target Priority.",
      "Download the result and check readability, links and any important document features."
    ],
    "input": "One PDF",
    "output": "One PDF; an unchanged original or an over-target result can be returned when further reduction is not achievable",
    "settings": "Target and level tabs; 100, 200 or 500 KB presets and custom KB input; Low, Recommended and High levels; separate grayscale consent; Target Priority confirmation.",
    "usecase": "Preparing reports or scans for upload limits and reducing document attachments.",
    "limitations": "A target is a request, not a guarantee. The preferred target window is 20,000 bytes below the target through the target. Target Priority can rasterize pages, severely blur fine text and remove selectable text or interactive features; it requires explicit consent. Signed PDFs are preserved unchanged.",
    "processing": "The selected file is uploaded to ZipDrop's backend for processing. A browser preview does not make compression local-only. Keep the original until you have reviewed the downloaded result.",
    "faqs": [
      [
        "How is Target Size different from Compression Level?",
        "Target Size searches toward a requested byte ceiling. Compression Level applies Low, Recommended or High settings without requiring a particular output size."
      ],
      [
        "What does Target Priority change?",
        "After a quality-preserving attempt misses the ceiling, the confirmation can authorize more aggressive raster compression. Fine text may become unreadable and selectable text or interactive features may be lost."
      ],
      [
        "Are KB targets exact?",
        "No. One KB is 1,000 bytes. The preferred window is target minus 20,000 bytes through the target, but the actual result depends on the document and permitted quality changes."
      ],
      [
        "Can I keep colour and avoid destructive compression?",
        "Keep grayscale disabled and choose Keep Better Quality when offered. Review the downloaded PDF; a readable quality-preserving result can remain above your requested target."
      ]
    ],
    "links": [
      [
        "Compress an image",
        "/compression/compress-image"
      ],
      [
        "Edit a PDF directly",
        "/pdf-editor"
      ],
      [
        "Read the PDF compression guide",
        "/blog/compress-pdf-without-losing-quality"
      ]
    ],
    "category": "Compression Tools",
    "categoryPath": "/compression"
  },
  "/compression/compress-image": {
    "h1": "Compress Image",
    "title": "Compress Images to a Target Size Online | ZipDrop",
    "meta": "Compress JPG, PNG and WebP images toward a target KB size or quality level. Check output dimensions and actual bytes before using the downloaded image.",
    "intro": "Choose a target size or quality level for one JPG, PNG or WebP image and compare the downloaded size with your requirement.",
    "steps": [
      "Upload a JPG, PNG or WebP image up to 50 MB.",
      "Choose a target preset or enter a custom KB value; clear the target to use quality levels.",
      "Compress the image and review its dimensions, file size and reduction.",
      "Download the result, keeping the original if the quality or size is unsuitable."
    ],
    "input": "One JPG/JPEG, PNG or WebP image",
    "output": "An image in the corresponding input format, or the original if it already fits",
    "settings": "50, 100, 200 and 500 KB presets; custom KB input; Low, Recommended and High quality choices when no target is selected.",
    "usecase": "Reducing photos and graphics for application uploads, attachments and web content.",
    "limitations": "This page tries a bounded set of encoding settings rather than guaranteeing a byte-perfect result. It does not offer width/height resizing controls. Enter MB requirements as KB, for example 1 MB as 1,000 KB. Animated output is not preserved.",
    "processing": "The selected file is uploaded to ZipDrop's backend for processing. A browser preview does not make compression local-only. Keep the original until you have reviewed the downloaded result.",
    "faqs": [
      [
        "Can I enter a target in MB?",
        "The current input uses KB. Use decimal units: enter 1,000 KB for a 1 MB requirement. Check the actual downloaded bytes against your destination's limit."
      ],
      [
        "Will every image reach my target?",
        "No. The tool tests a limited set of quality or optimization options and may return a result above the target. Complex images and very small limits can require separate resizing."
      ],
      [
        "Does target compression change image dimensions?",
        "This page does not provide dimension controls. Its target procedure changes encoding settings; use Image Resizer separately if you need fewer pixels."
      ],
      [
        "What happens with PNG and animated WebP?",
        "PNG uses available lossless or optimized encoding, which may alter its palette. WebP compression produces a still-image result rather than preserving animation."
      ]
    ],
    "links": [
      [
        "Resize image dimensions",
        "/image-tools/resize"
      ],
      [
        "Compress JPG",
        "/compression/jpg"
      ],
      [
        "Background removal guide",
        "/blog/remove-image-background-free"
      ]
    ],
    "category": "Compression Tools",
    "categoryPath": "/compression"
  },
  "/compression/jpg": {
    "h1": "Compress JPG",
    "title": "Compress JPG Online with Adjustable Quality | ZipDrop",
    "meta": "Reduce JPG and JPEG file sizes with quality presets or a custom setting. Choose progressive output, inspect dimensions and download the compressed image.",
    "intro": "Re-encode a JPG or JPEG with an adjustable quality setting and optional progressive JPEG output.",
    "steps": [
      "Upload one JPG or JPEG within the 50 MB limit.",
      "Choose High Quality, Balanced, Smaller File or Custom Quality.",
      "Set the progressive JPEG option and start compression.",
      "Review size and appearance, then download the JPG."
    ],
    "input": "One JPG or JPEG image",
    "output": "One JPEG image",
    "settings": "Quality presets 90, 80 and 65; custom quality 1–95; progressive JPEG toggle.",
    "usecase": "Preparing photos for websites, emails and forms that accept JPEG.",
    "limitations": "JPEG re-encoding can introduce artifacts and does not restore detail already lost. Results depend on the available server encoder and may shrink very little or be larger than the original. JPEG has no alpha transparency.",
    "processing": "The selected file is uploaded to ZipDrop's backend for processing. A browser preview does not make compression local-only. Keep the original until you have reviewed the downloaded result.",
    "faqs": [
      [
        "Which JPG quality should I choose?",
        "Start with Balanced, then compare the result. High Quality retains more visual detail, while Smaller File uses a lower quality setting; neither guarantees a particular reduction."
      ],
      [
        "What is progressive JPEG?",
        "A progressive JPEG can display in successive detail passes in compatible viewers. It remains a JPEG and does not guarantee a smaller file."
      ],
      [
        "Can this produce transparent JPEGs?",
        "No. JPEG does not support an alpha channel. Keep PNG or WebP for images that need transparent backgrounds."
      ],
      [
        "Why is an already-compressed JPG barely smaller?",
        "It may already use efficient encoding or a low quality setting. Further reduction can require visibly lower quality or fewer pixels, which this page does not resize."
      ]
    ],
    "links": [
      [
        "Compress to a target size",
        "/compression/compress-image"
      ],
      [
        "Convert JPG to PNG",
        "/conversion/jpg-to-png"
      ],
      [
        "Background removal guide",
        "/blog/remove-image-background-free"
      ]
    ],
    "category": "Compression Tools",
    "categoryPath": "/compression"
  },
  "/compression/png": {
    "h1": "Compress PNG",
    "title": "Compress PNG Online – Lossless or Optimized | ZipDrop",
    "meta": "Optimize PNG file size using lossless or palette-optimized modes. Review colours, transparent edges and actual savings before downloading the result.",
    "intro": "Optimize a PNG using the available lossless path or an optimized mode that can reduce its colour palette.",
    "steps": [
      "Upload one PNG within the 50 MB limit.",
      "Choose Lossless or Optimized compression.",
      "Optionally request oxipng in lossless mode and start compression.",
      "Compare transparent edges, colours and output size before downloading."
    ],
    "input": "One PNG image",
    "output": "One PNG image",
    "settings": "Lossless/Optimized modes and an optional oxipng preference for lossless processing when available.",
    "usecase": "Reducing screenshots, interface graphics and transparent illustrations.",
    "limitations": "Lossless mode is intended to retain image samples while rewriting encoding; metadata and orientation handling can differ. Optimized mode may reduce colours. Encoder availability affects the path used, and neither mode guarantees a smaller file. Inspect alpha edges rather than assuming every optimization is visually identical.",
    "processing": "The selected file is uploaded to ZipDrop's backend for processing. A browser preview does not make compression local-only. Keep the original until you have reviewed the downloaded result.",
    "faqs": [
      [
        "What is the difference between PNG modes?",
        "Lossless focuses on encoding optimization. Optimized permits palette reduction where supported, so gradients and colours can change."
      ],
      [
        "Does optimized PNG always use 256 colours?",
        "No. Palette behaviour depends on the available encoder and image. Some fallback paths retain a full-colour PNG when palette conversion is not suitable."
      ],
      [
        "Will transparent backgrounds remain usable?",
        "PNG supports transparency and these paths support alpha handling, but palette changes can affect edges. Inspect the downloaded image on both light and dark backgrounds."
      ],
      [
        "Why does the oxipng option make little difference?",
        "The optional encoder may be unavailable or the file may already be optimized. A fallback can be used, and PNG savings depend on its content."
      ]
    ],
    "links": [
      [
        "Resize a PNG",
        "/image-tools/resize"
      ],
      [
        "Convert PNG to JPG",
        "/conversion/png-to-jpg"
      ],
      [
        "Background removal guide",
        "/blog/remove-image-background-free"
      ]
    ],
    "category": "Compression Tools",
    "categoryPath": "/compression"
  },
  "/compression/webp": {
    "h1": "Compress WebP Images Online",
    "title": "Compress WebP Images Online – Free",
    "meta": "Compress WebP images online and reduce file size with adjustable quality. Free to use, no account needed. Upload, compress and download.",
    "intro": "Reduce the file size of a WebP image with adjustable quality or lossless encoding. Start by uploading a WebP, then choose a compression mode and download the result.",
    "steps": [
      "Upload one WebP within the 50 MB limit, preferably a static image.",
      "Choose Lossy or Lossless; set a quality preset or custom lossy quality.",
      "Review the animated-input warning and start compression.",
      "Download and inspect the still image, transparency and actual size."
    ],
    "input": "One WebP image; static inputs recommended",
    "output": "A still WebP image, not an animation",
    "settings": "Lossy/Lossless modes, lossy quality presets 90/80/65, custom quality 1–95 and an animated-input option.",
    "usecase": "Reducing static web graphics and photos while retaining a format that supports transparency.",
    "limitations": "The worker has first-frame handling for animated inputs and does not preserve all frames. The current unchecked animated-input option does not reliably reject animations, so do not rely on it as a filter. Keep original animations. Lossless optimization need not produce a smaller file.",
    "processing": "The selected file is uploaded to ZipDrop's backend for processing. A browser preview does not make compression local-only. Keep the original until you have reviewed the downloaded result.",
    "faqs": [
      [
        "Will an animated WebP remain animated?",
        "No. This workflow produces a still-image result; animated inputs can be processed using their first frame. Retain the original animation."
      ],
      [
        "Does unchecking Allow animated WebP always reject animations?",
        "No. The current rejection check is not reliable across the processing paths. Use a static WebP for predictable output rather than relying on that checkbox."
      ],
      [
        "How does quality work in lossless mode?",
        "Lossless mode requests lossless encoding rather than using the lossy quality presets. File size still depends on the image and encoder."
      ],
      [
        "Can WebP keep a transparent background?",
        "The format and supported encoding paths can retain transparency. Review the downloaded still image, especially if the original is animated or has delicate alpha edges."
      ]
    ],
    "links": [
      [
        "Convert WebP to JPG",
        "/conversion/webp-to-jpg"
      ],
      [
        "Compress an image toward a target",
        "/compression/compress-image"
      ],
      [
        "Background removal guide",
        "/blog/remove-image-background-free"
      ]
    ],
    "category": "Compression Tools",
    "categoryPath": "/compression"
  },
  "/compression/create-zip": {
    "h1": "Create ZIP",
    "title": "Create ZIP Archives from Files and Folders | ZipDrop",
    "meta": "Combine files and folders into a ZIP in your browser. Choose an archive name and compression level while retaining available folder paths.",
    "intro": "Package selected files and folders into a downloadable ZIP archive, with browser-side compression and folder paths.",
    "steps": [
      "Add files or choose a folder; supported folder drops can include its contents.",
      "Review the list and remove unwanted files.",
      "Set the archive name and choose Store, Fast, Balanced or Maximum.",
      "Create the ZIP and download it before resetting or leaving the page."
    ],
    "input": "Selected files and folder contents, subject to browser resources",
    "output": "One ZIP archive",
    "settings": "File and folder selection, supported folder drag-and-drop, per-file removal, archive name and four compression levels.",
    "usecase": "Bundling project folders, reports or mixed attachments into one archive.",
    "limitations": "Already-compressed JPEG, video and archive files may shrink very little; ZIP headers can add overhead. Browser memory, ZIP-format and download limits apply. Folder access depends on browser support, and packaging does not add password protection.",
    "processing": "ZIP creation runs in your browser and does not upload the selected contents to the backend. Download the archive to retain a copy after closing the page.",
    "faqs": [
      [
        "Why is my ZIP nearly as large as its files?",
        "Formats such as JPEG, MP4 and existing ZIP archives already compress their data. Wrapping them in a ZIP mainly bundles them and can add a little overhead."
      ],
      [
        "What does Store mean?",
        "Store packages files without DEFLATE compression. It can be useful for already-compressed content or when creation speed matters more than compression."
      ],
      [
        "Are folder names preserved?",
        "Available relative folder paths are used when files are added through supported folder selection or folder drops. Review the file list before creating the archive."
      ],
      [
        "Can I password-protect this ZIP?",
        "This archive creator does not provide password encryption. It packages and optionally compresses the selected files."
      ]
    ],
    "links": [
      [
        "Extract a ZIP",
        "/compression/extract-zip"
      ],
      [
        "Compress photos before archiving",
        "/compression/compress-image"
      ],
      [
        "Guide to sending larger files",
        "/blog/send-large-files-online"
      ]
    ],
    "category": "Compression Tools",
    "categoryPath": "/compression"
  },
  "/compression/extract-zip": {
    "h1": "Unzip Files Online",
    "title": "Unzip Files Online – Free ZIP Extractor",
    "meta": "Extract ZIP files online without installing software. Upload a ZIP archive and download the files inside it. Free, with no account needed.",
    "intro": "Open a ZIP archive in your browser and choose the files to extract. Start by selecting your archive, then download one file directly or selected files together as a ZIP.",
    "steps": [
      "Choose a ZIP archive and wait for its contents to be inspected.",
      "Select individual files or use Select All and Clear.",
      "Extract the selection: one file downloads directly; multiple files are repackaged as a ZIP.",
      "Download the result and keep the original archive until you have checked it."
    ],
    "input": "One unencrypted, single-volume ZIP using Store or DEFLATE",
    "output": "One selected file, or a ZIP of selected files preserving their paths",
    "settings": "Entry selection, Select All/Clear, direct single-file download and multiple-file ZIP output.",
    "usecase": "Retrieving specific attachments from an archive without downloading every entry separately.",
    "limitations": "Limits include 4,096 directory entries, a 1 MiB central directory, 256 MiB per expanded entry and 512 MiB total expanded content. An additional expansion-ratio check applies (200:1 with a 64 MiB allowance). Encrypted, split-volume, ZIP64 and unsupported compression methods are not supported; malformed or disallowed paths can be rejected.",
    "processing": "Archive inspection and extraction run in your browser. These bounds reduce resource exposure but are not a guarantee against every malicious archive; only open extracted files you trust.",
    "faqs": [
      [
        "Can I extract RAR, 7z or password-protected ZIP files?",
        "No. This page supports the implemented unencrypted ZIP workflow, not RAR, 7z or encrypted archives."
      ],
      [
        "What are the extraction limits?",
        "The current implementation permits up to 4,096 entries, a 1 MiB central directory, 256 MiB per expanded entry and 512 MiB total expanded content, with additional expansion-ratio checks."
      ],
      [
        "Why do several selected files download as another ZIP?",
        "Multiple entries are repackaged into a ZIP so their relative paths can travel together. Selecting one file provides that file directly."
      ],
      [
        "Why can an archive fail despite being small on disk?",
        "Expanded sizes, unusually high compression ratios, unsupported methods, encryption, directory metadata or malformed paths can exceed the inspection rules even when the compressed file is small."
      ]
    ],
    "links": [
      [
        "Create a ZIP archive",
        "/compression/create-zip"
      ],
      [
        "View file metadata",
        "/utility-tools/metadata"
      ],
      [
        "Guide to sharing files",
        "/blog/free-file-transfer-online"
      ]
    ],
    "category": "Compression Tools",
    "categoryPath": "/compression"
  },
  "/image-tools/editor": {
    "h1": "Image Editor",
    "title": "Online Image Editor – Crop, Adjust and Annotate | ZipDrop",
    "meta": "Edit images with cropping, resizing, rotation, filters, drawing, text and overlays. Export PNG, JPEG or WebP; background removal uses server processing.",
    "intro": "Edit a single image with canvas tools for cropping, resizing, rotation, colour adjustments and added annotations.",
    "steps": [
      "Choose a browser-decodable image to open the canvas.",
      "Use crop, resize, rotate or flip; adjust brightness, contrast, saturation and the available tonal controls.",
      "Apply filters or effects, draw, or add text, shapes, stickers, frame overlays and a text watermark.",
      "Choose PNG, JPEG or WebP and an applicable quality setting, then download the flattened image."
    ],
    "input": "Browser-decodable PNG, JPEG, WebP, GIF or SVG; format support depends on the browser",
    "output": "PNG, JPEG or WebP still image",
    "settings": "Crop ratios; width/height presets; rotation/flip; brightness, contrast, saturation, exposure, highlights, shadows, temperature and tint; filters/intensity; blur, sharpen-labelled contrast and vignette; drawing, text, shapes, emoji stickers, frame overlays, watermark, undo/redo, zoom and compare.",
    "usecase": "Preparing social images, annotating a screenshot and adjusting a photo before sharing.",
    "limitations": "Animated and vector inputs export as a flattened still image. Frames are simple overlays and the Sharpen control adjusts contrast rather than providing advanced deconvolution. Large images can exceed browser resources. The displayed 20 MB suggestion is not enforced by the shared importer.",
    "processing": "These operations run in your browser. Background removal is a separate action that uploads the selected source image to ZipDrop's backend. Exported images contain the flattened canvas, not editable layers.",
    "faqs": [
      [
        "Can I edit without uploading my image?",
        "The canvas edits and image export run in your browser. Background removal is the exception: choosing it sends the selected source image to the backend."
      ],
      [
        "What edits and overlays are available?",
        "The workspace offers crop, resize, rotate, flip, adjustments, filters, effects, drawing, text, shapes, emoji stickers, simple frame overlays and text watermarks."
      ],
      [
        "Can I export editable layers or an animated GIF?",
        "No. PNG, JPEG and WebP exports flatten the canvas to a still image. The output does not preserve animation or separately editable overlay layers."
      ],
      [
        "Does background removal use all my current canvas edits?",
        "The current background-removal action sends the selected source file, rather than the flattened edited canvas. Download important edits first if you need to keep a separate copy."
      ]
    ],
    "links": [
      ["Whiten teeth in a photo", "/image-tools/teeth-whitening"],
      ["Add text to an image", "/image-tools/add-text"],
      [
        "Crop an image",
        "/image-tools/crop"
      ],
      [
        "Resize an image",
        "/image-tools/resize"
      ],
      [
        "Background removal guide",
        "/blog/remove-image-background-free"
      ]
    ],
    "category": "Image Tools",
    "categoryPath": "/image-tools"
  },
  "/image-tools/crop": {
    "h1": "Image Cropper",
    "title": "Crop Images Online – Ratios and Custom Selections | ZipDrop",
    "meta": "Crop images with free, preset or custom-ratio selections, then export PNG, JPEG or WebP. Review crop boundaries, dimensions and the downloaded still image.",
    "intro": "Choose the part of an image to keep using a free selection, a preset aspect ratio or a custom ratio in the crop workspace.",
    "steps": [
      "Upload an image and open Crop & Rotate if it is not already selected.",
      "Drag the crop selection and choose Free, Custom or an aspect-ratio preset.",
      "Choose Apply Crop, then review the result and any output dimension changes.",
      "Export the cropped image as PNG, JPEG or WebP."
    ],
    "input": "Browser-decodable PNG, JPEG, WebP, GIF or SVG",
    "output": "Cropped PNG, JPEG or WebP still image",
    "settings": "Free/custom ratios; 1:1, 16:9, 4:3, 3:4 and 9:16 presets; crop selection; Apply/Cancel; quarter-turn rotation; shared output dimensions and format controls.",
    "usecase": "Removing unwanted edges, focusing on a subject and preparing an image for a layout.",
    "limitations": "Cropping removes selected image area; resizing is a separate control. Current ratio calculations can differ from pixel-space ratios on non-square sources, so check output dimensions. GIF/WebP animation and SVG vectors are not retained in the still-image export.",
    "processing": "These operations run in your browser. Background removal is a separate action that uploads the selected source image to ZipDrop's backend. Exported images contain the flattened canvas, not editable layers.",
    "faqs": [
      [
        "Does cropping reduce pixels or just change file quality?",
        "Cropping selects a smaller source region. JPEG or WebP quality is an additional export choice, and file size depends on both the selected area and encoding."
      ],
      [
        "Can I specify my own crop ratio?",
        "Yes. Choose Custom and enter its width and height ratio values. Review the resulting dimensions, especially on a non-square source image."
      ],
      [
        "Can I undo a crop?",
        "The shared editor provides Undo/Redo and Back to Original while the image remains open. Keep your original file when downloading the result."
      ],
      [
        "Which export should I use for transparent areas?",
        "Choose PNG, or WebP where supported, for alpha transparency. JPEG does not support transparent pixels."
      ]
    ],
    "links": [
      [
        "Resize rather than crop",
        "/image-tools/resize"
      ],
      [
        "Open all image editing tools",
        "/image-tools/editor"
      ],
      [
        "Background removal guide",
        "/blog/remove-image-background-free"
      ]
    ],
    "category": "Image Tools",
    "categoryPath": "/image-tools"
  },
  "/image-tools/resize": {
    "h1": "Image Resizer",
    "title": "Resize Images Online by Width and Height | ZipDrop",
    "meta": "Resize an image by pixel width and height or choose a preset. Keep both dimensions proportional manually and export PNG, JPEG or WebP.",
    "intro": "Set an image's pixel width and height or use a dimension preset, then download the resized still image.",
    "steps": [
      "Upload an image and open the Resize controls.",
      "Enter the output width and height in pixels, or select a preset.",
      "For proportional resizing, calculate both dimensions using the same scale factor; review the canvas.",
      "Choose an output format and applicable quality, then download."
    ],
    "input": "Browser-decodable PNG, JPEG, WebP, GIF or SVG",
    "output": "Resized PNG, JPEG or WebP still image",
    "settings": "Independent pixel width/height fields; 1280×720, 1920×1080, 1080×1080 and 1080×1350 presets; shared export format and quality controls.",
    "usecase": "Preparing image dimensions for web layouts, profile graphics and attachments.",
    "limitations": "There is no automatic aspect-ratio lock or percentage mode in the current Resize panel. Changing width and height independently can stretch an image. Upscaling cannot recreate missing detail; prior cropping also affects final canvas dimensions. Animated and vector sources export as still raster images.",
    "processing": "These operations run in your browser. Background removal is a separate action that uploads the selected source image to ZipDrop's backend. Exported images contain the flattened canvas, not editable layers.",
    "faqs": [
      [
        "Does this preserve the aspect ratio automatically?",
        "No. Width and height are independent. To preserve proportions, multiply both original dimensions by the same factor and enter the resulting pair."
      ],
      [
        "Can I resize by percentage?",
        "There is no percentage input in the current panel. Calculate the equivalent width and height, then enter them in pixels."
      ],
      [
        "Will enlarging a small image restore detail?",
        "No. Increasing pixel dimensions resamples the image; it cannot restore details absent from the original."
      ],
      [
        "Does a smaller width guarantee a target file size?",
        "No. Pixel dimensions, image content, format and export quality all affect bytes. Use the separate target image compressor if you also need to try a KB ceiling."
      ]
    ],
    "links": [
      [
        "Crop the image instead",
        "/image-tools/crop"
      ],
      [
        "Compress toward a target size",
        "/compression/compress-image"
      ],
      [
        "Background removal guide",
        "/blog/remove-image-background-free"
      ]
    ],
    "category": "Image Tools",
    "categoryPath": "/image-tools"
  },
  "/image-tools/background-remover": {
    "h1": "Background Remover",
    "title": "Remove Image Backgrounds – Transparent PNG | ZipDrop",
    "meta": "Remove backgrounds from JPG, PNG and WebP images with server processing. Inspect fine edges in the preview and download the transparent PNG result.",
    "intro": "Upload one image for background removal, inspect the cutout and download the resulting PNG with transparency.",
    "steps": [
      "Upload a JPG, PNG or WebP image within the 20 MB limit.",
      "Choose Remove Background and wait for server processing.",
      "Inspect the before/after slider, zoom and optional background preview colours.",
      "Download the PNG and check edges against its intended background."
    ],
    "input": "One JPG/JPEG, PNG or WebP image up to 20 MB",
    "output": "PNG image with an alpha channel",
    "settings": "Before/after comparison slider, zoom controls and transparent/colour/gradient preview backgrounds.",
    "usecase": "Preparing product photos, profile cutouts and images for presentations.",
    "limitations": "Hair, glass, fine edges, low contrast and busy backgrounds can produce imperfect cutouts. Preview colours are for inspection and are not applied by the current download action. This page processes one image at a time and does not provide manual edge painting.",
    "processing": "The image is uploaded to ZipDrop's backend for background removal. The comparison preview runs in the browser; it does not make subject detection browser-local. Keep the original and review the returned PNG.",
    "faqs": [
      [
        "Is background removal processed on my device?",
        "No. The selected image is sent to ZipDrop's backend for removal. The local preview only displays the source and returned result."
      ],
      [
        "Can I download a transparent PNG?",
        "Yes. The tool returns a PNG cutout with an alpha channel. Check it over a contrasting background to inspect transparent edges."
      ],
      [
        "Why do hair or transparent objects look imperfect?",
        "Fine strands, reflective or translucent objects, shadows and similar foreground/background colours can confuse subject separation. Use a clearer source and review the returned edges."
      ],
      [
        "Do preview background colours become part of the download?",
        "No. The current colour and gradient choices change the preview behind the PNG. The download uses the returned PNG rather than compositing that preview background."
      ]
    ],
    "links": [
      [
        "Continue with the Image Editor",
        "/image-tools/editor"
      ],
      [
        "Resize a cutout",
        "/image-tools/resize"
      ],
      [
        "Background removal guide",
        "/blog/remove-image-background-free"
      ]
    ],
    "category": "Image Tools",
    "categoryPath": "/image-tools"
  },
  "/image-tools/teeth-whitening": {
    "h1": "Teeth Whitener",
    "title": "Whiten Teeth in Photos Online - Free Editor",
    "meta": "Whiten teeth in a photo with a browser brush. Adjust intensity and softness, compare the result, then download a JPEG, PNG or WebP image.",
    "intro": "Reduce yellow tones in a smile using a selective photo brush. This tool edits the picture only; review the result before downloading a separate image.",
    "steps": [
      "Open an image or drag it into the canvas. Teeth Whitener is selected for this page; on mobile, use More to open its controls.",
      "Set Brush size, Whitening intensity and Softness, then brush only over the teeth. Use Erase to remove treatment from an area.",
      "Adjust intensity or softness while the treatment is uncommitted, use Before / After to compare, then choose Apply Whitening.",
      "Choose JPEG, PNG or WebP and the displayed quality setting, then select Download Image. Keep the original for comparison."
    ],
    "input": "One browser-decodable image; the picker accepts image files, including PNG, JPEG, WebP, GIF and SVG",
    "output": "A still JPEG, PNG or WebP image",
    "settings": "Brush size 12–140 image pixels; intensity and softness 0–100; Brush, Erase, Before / After, Apply Whitening and Reset Whitening; shared Undo and Redo.",
    "usecase": "Adjusting the appearance of a smile in a portrait while leaving other parts of the picture untreated.",
    "limitations": "Results depend on lighting, colour and available image detail. The brush uses colour-aware masking rather than automatic tooth recognition: avoid painting lips, gums or skin. Dark regions receive less adjustment. Check the image at full size; animated input is exported as a still image. The original file is not overwritten.",
    "processing": "Whitening and image export run in the browser without uploading the photo for this operation. Background removal is a separate editor action that sends the selected image to the server.",
    "faqs": [
      [
        "Is the Teeth Whitener free?",
        "Yes. The photo brush and its available image exports can be used without payment."
      ],
      [
        "Do I need an account?",
        "No. Open a supported image and use the brush without creating an account."
      ],
      [
        "Does whitening upload my photo?",
        "No. Whitening runs on the browser canvas. The separate Background Remover action uploads the selected source image to the server."
      ],
      [
        "Can I use the brush on my phone?",
        "Yes. The mobile workspace supports touch painting. Open More, choose Teeth Whitener and use a short stroke before reviewing the result."
      ],
      [
        "Which image formats can I export?",
        "Choose JPEG, PNG or WebP in the export controls. Browser decoding determines which source files open; GIF input does not retain animation in the exported picture."
      ]
    ],
    "links": [
      [
        "Open the Image Editor",
        "/image-tools/editor"
      ],
      [
        "Crop an image",
        "/image-tools/crop"
      ],
      [
        "Resize an image",
        "/image-tools/resize"
      ],
      [
        "Remove an image background",
        "/image-tools/background-remover"
      ],
      [
        "Read the photo whitening guide",
        "/blog/how-to-whiten-teeth-in-a-photo"
      ]
    ],
    "category": "Image Tools",
    "categoryPath": "/image-tools"
  },
  "/image-tools/add-text": {
    "h1": "Add Text to Image",
    "title": "Add Text to Photos Online - Free Image Editor",
    "meta": "Add captions and labels to images in your browser. Choose a colour, move and scale each text object, then download JPEG, PNG or WebP.",
    "intro": "Place a caption or label on a photo using an editable text object. Choose its colour, then move, scale or rotate it before exporting a separate picture.",
    "steps": [
      "Open or drop an image. Text is selected for this page; on mobile, open the Text controls from the bottom toolbar.",
      "Enter a caption in Text, choose Text colour and select Add Text to create an object.",
      "Select the added text on the canvas or in Added objects. Drag it, use its transformation handles, or adjust Move X, Move Y, Scale and Rotate.",
      "Review placement and contrast, choose JPEG, PNG or WebP and select Download Image. Use Undo or remove an object if you want to revise it."
    ],
    "input": "One browser-decodable image, including supported PNG, JPEG, WebP, GIF or SVG files",
    "output": "A still JPEG, PNG or WebP containing the rendered caption",
    "settings": "Text entry; Text colour presets, HEX and custom picker; Add Text; object selection, movement, scaling, rotation and deletion; export format and quality.",
    "usecase": "Adding a short caption, diagram label or image annotation before sending a picture or using it in a presentation.",
    "limitations": "Text is rendered into the downloaded image rather than exported as an editable text layer. This panel does not offer font-family or numeric font-size selection: use the existing Scale control for size. To change an added caption's words, remove that object and add the revised text. Animation is not retained. Keep the original image.",
    "processing": "Caption rendering and export take place in the browser. Choosing the separate Background Remover action sends the selected source image to the server.",
    "faqs": [
      [
        "Can I add text without an account?",
        "Yes. Open the image, enter a caption and use Add Text without signing up."
      ],
      [
        "Can I move and resize the caption?",
        "Yes. Select its object, drag it or adjust Move X and Move Y. Use the Scale slider or resize handle to change its displayed size; Rotate changes its angle."
      ],
      [
        "Can I choose a font in the Text panel?",
        "No. The Text panel currently has text entry and colour controls. It uses the editor's existing text rendering; font-family controls belong to the separate Watermark tool."
      ],
      [
        "Does adding a caption send the image to a server?",
        "No. Adding text and downloading the result use the browser canvas. Background removal is a separate operation that uploads the source image."
      ],
      [
        "Will the downloaded caption remain editable?",
        "No. JPEG, PNG and WebP exports contain rendered pixels. Keep the editor open and retain the source if you need to make another version."
      ]
    ],
    "links": [
      [
        "Open the Image Editor",
        "/image-tools/editor"
      ],
      [
        "Crop an image",
        "/image-tools/crop"
      ],
      [
        "Resize an image",
        "/image-tools/resize"
      ],
      [
        "Remove an image background",
        "/image-tools/background-remover"
      ],
      [
        "Read the caption guide",
        "/blog/add-text-to-a-photo-online"
      ]
    ],
    "category": "Image Tools",
    "categoryPath": "/image-tools"
  }
};

