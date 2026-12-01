import Link from "next/link";
import BlogArticle, { Table, Note } from "@/components/BlogArticle";
import { blogMetadata } from "@/components/BlogArticleShared";

const meta = {
  slug: "convert-heic-to-jpg-online",
  title: "How to Convert HEIC to JPG Online (Free Methods) | ZipDrop",
  description:
    "Convert iPhone HEIC photos to JPG using built-in phone or computer tools or an online converter, then reduce the JPG size without losing unnecessary detail.",
  published: "2026-12-01",
  modified: "2026-12-01",
  category: "File Conversion",
  readingTime: 6,
  keywords: [
    "heic to jpg",
    "convert heic to jpg",
    "heic to jpeg online",
    "iphone photo format",
  ],
  cta: { href: "/compression/jpg", label: "Compress the converted JPG" },
  sections: [
    "Short answer: export a JPG copy, keep the HEIC original",
    "What HEIC is and why compatibility varies",
    "How to convert HEIC to JPG on iPhone",
    "How to convert HEIC on Windows",
    "How to convert HEIC on a Mac",
    "Using an online HEIC converter safely",
    "Reducing the JPG size afterwards",
    "Conclusion",
  ],
  faqs: [
    {
      q: "Does ZipDrop convert HEIC files directly?",
      a: "No. ZipDrop's image tools currently accept JPG, PNG and WEBP. Convert the HEIC photo to JPG with your phone or computer first, then you can compress or convert the JPG with ZipDrop.",
    },
    {
      q: "Is converting HEIC to JPG lossy?",
      a: "Yes. HEIC and JPEG both use lossy compression, and exporting a new JPG re-encodes the image. Use the highest available quality setting and keep the original HEIC file if you may need it later.",
    },
    {
      q: "Why can't Windows open my iPhone photos?",
      a: "Windows needs the HEIF Image Extensions and, for some photos, the HEVC Video Extensions from Microsoft. Without them, Photos and File Explorer may not preview or open HEIC files.",
    },
    {
      q: "Can I stop my iPhone from saving photos as HEIC?",
      a: "Yes. In Settings, go to Camera, then Formats, and choose Most Compatible. New photos will be saved as JPEG instead of HEIC. This does not convert photos you already took.",
    },
    {
      q: "Does converting to JPG reduce photo quality?",
      a: "A high-quality JPG copy looks very similar to the original for most uses, but it is not mathematically identical. Repeatedly opening and re-saving a JPG can introduce visible artifacts, so convert once from the original.",
    },
  ],
};

export const metadata = blogMetadata(meta);

export default function Page() {
  return (
    <BlogArticle
      meta={meta}
      h1="How to Convert HEIC to JPG Online"
      intro={
        <>
          <strong>Short answer:</strong> export the photo as JPEG from the app
          that created it, or use a HEIC converter, then keep the original HEIC
          file as your master copy. On iPhone, Settings → Camera → Formats → Most
          Compatible makes new photos save as JPG. ZipDrop does not currently
          convert HEIC directly, but once you have a JPG you can{" "}
          <Link className="zd-blog-link" href="/compression/jpg">
            compress it
          </Link>{" "}
          or convert it to PNG or WEBP in the browser.
        </>
      }
      related={[
        { href: "/blog/remove-image-background-free", label: "Remove an image background for free" },
        { href: "/blog/web-file-transfer", label: "Share files without installing an app" },
        { href: "/blog/phone-to-pc-file-transfer", label: "Transfer files from phone to PC" },
        { href: "/blog/compress-pdf-without-losing-quality", label: "Compress a PDF without losing quality" },
      ]}
    >
      <h2 id="short-answer-export-a-jpg-copy-keep-the-heic-original">
        Short answer: export a JPG copy, keep the HEIC original
      </h2>
      <p>
        HEIC is the default photo format on many iPhones. It stores a good-looking
        photo in less space than JPEG, but it is not accepted everywhere. Older
        websites, some upload forms, Windows PCs without extra codecs and a few
        Android apps still expect JPG or PNG. Converting a copy to JPG solves the
        compatibility problem without deleting the original.
      </p>
      <p>
        The important detail is to convert once, from the original HEIC, at the
        highest quality you can. Converting an already converted JPG again adds
        another round of lossy compression and can make edges and fine texture
        look muddy.
      </p>

      <h2 id="what-heic-is-and-why-compatibility-varies">
        What HEIC is and why compatibility varies
      </h2>
      <p>
        HEIC stands for High Efficiency Image Container. It is based on the HEIF
        format and typically uses HEVC compression. Apple adopted it because it
        can store a similar-looking image at a smaller size than JPEG. The
        trade-off is that the format depends on codec support, and support is not
        universal.
      </p>
      <Table
        head={["Platform", "HEIC support", "Practical result"]}
        rows={[
          ["iPhone and iPad", "Native", "Photos app opens HEIC directly"],
          ["macOS", "Native in recent versions", "Preview and Photos can open and export HEIC"],
          ["Windows 10/11", "Requires extensions", "Install HEIF Image Extensions to preview photos"],
          ["Android", "Varies by app and version", "Some gallery apps open HEIC; others do not"],
          ["Websites and forms", "Often limited", "JPG or PNG is the safer upload format"],
        ]}
      />

      <h2 id="how-to-convert-heic-to-jpg-on-iphone">
        How to convert HEIC to JPG on iPhone
      </h2>
      <h3>Option 1: change the camera format</h3>
      <ol>
        <li>Open Settings.</li>
        <li>Go to Camera, then Formats.</li>
        <li>Select Most Compatible.</li>
      </ol>
      <p>
        New photos will be captured as JPEG. This does not change photos already
        in your library. If you only need JPG for sharing, this is the simplest
        long-term fix, though HEIC usually saves more storage space.
      </p>

      <h3>Option 2: share or export as JPG</h3>
      <ol>
        <li>Open the photo in the Photos app.</li>
        <li>Tap Share.</li>
        <li>
          Choose an option such as Save to Files, Mail or a compatible app. When
          iPhone shares a photo with an app that does not support HEIC, it
          normally exports a JPEG copy.
        </li>
      </ol>
      <p>
        The exact labels vary by iOS version, so check the format shown in the
        share sheet before assuming the copy is JPG. If an app accepts HEIC, it
        may keep the original format.
      </p>
      <Note>
        Avoid screenshotting a photo to &ldquo;convert&rdquo; it. A screenshot
        captures the screen resolution, not the full camera image, and loses
        metadata.
      </Note>

      <h2 id="how-to-convert-heic-on-windows">How to convert HEIC on Windows</h2>
      <ol>
        <li>
          Install HEIF Image Extensions from the Microsoft Store. Some systems
          also need HEVC Video Extensions to decode certain files.
        </li>
        <li>Open the photo in the Photos app.</li>
        <li>
          Use the app&apos;s save or export option, or open the file in Paint and
          save a copy as JPEG.
        </li>
      </ol>
      <p>
        If the file still will not open, the codec may be missing or the file may
        be corrupt. A browser-based converter can be a useful fallback, but read
        the next section before uploading personal photos to one.
      </p>

      <h2 id="how-to-convert-heic-on-a-mac">How to convert HEIC on a Mac</h2>
      <ol>
        <li>Open the HEIC image in Preview.</li>
        <li>Choose File → Export.</li>
        <li>Select JPEG as the format and set the quality slider.</li>
        <li>Save the copy with a new name so the HEIC original stays intact.</li>
      </ol>
      <p>
        Preview is the most predictable route on macOS because it lets you choose
        the JPEG quality explicitly. Photos can also export a JPEG via File →
        Export → Export Photo.
      </p>

      <h2 id="using-an-online-heic-converter-safely">
        Using an online HEIC converter safely
      </h2>
      <p>
        Search results for &ldquo;HEIC to JPG&rdquo; include many sites with
        different privacy practices. Before uploading, check whether the site
        states how long it keeps files and whether it requires an account. A
        converter that processes the image in your browser is different from one
        that uploads it to a server. For personal or work photos, prefer a
        built-in operating system tool when one is available.
      </p>
      <p>
        ZipDrop&apos;s image tools are designed for files you choose to upload,
        and they accept JPG, PNG and WEBP rather than HEIC. If you use ZipDrop
        after converting, the file you upload is handled over HTTPS and processed
        for the selected task; it is not a permanent photo library.
      </p>

      <h2 id="reducing-the-jpg-size-afterwards">Reducing the JPG size afterwards</h2>
      <p>
        A HEIC photo can become a surprisingly large JPG because JPEG is less
        efficient. If the converted file is too big to email or upload, compress
        it rather than converting it again. ZipDrop&apos;s{" "}
        <Link className="zd-blog-link" href="/compression/jpg">
          Compress JPG tool
        </Link>{" "}
        lets you reduce quality in controlled steps, and{" "}
        <Link className="zd-blog-link" href="/compression/compress-image">
          Compress Image
        </Link>{" "}
        handles JPG, PNG and WEBP.
      </p>
      <ul>
        <li>Use a quality around 80–85 for photos that will be viewed on screen.</li>
        <li>Keep a higher quality for images with text, fine patterns or faces.</li>
        <li>Resize dimensions before compressing if the image is much larger than needed.</li>
        <li>Keep the HEIC original if you may print or re-edit the photo later.</li>
      </ul>
      <p>
        You can also convert the JPG to{" "}
        <Link className="zd-blog-link" href="/conversion/jpg-to-webp">
          WEBP
        </Link>{" "}
        for a smaller web image, or use the{" "}
        <Link className="zd-blog-link" href="/image-tools/background-remover">
          Background Remover
        </Link>{" "}
        if the photo needs a transparent cut-out. For sharing the finished image
        without email, use the{" "}
        <Link className="zd-blog-link" href="/blog/share-files-without-email">
          no-email file sharing guide
        </Link>
        .
      </p>

      <h2 id="conclusion">Conclusion</h2>
      <p>
        Converting HEIC to JPG is mostly about compatibility. Use the iPhone
        camera setting for future photos, export a copy on iPhone, Windows or Mac
        for existing ones, and treat the HEIC file as the original. Once you have
        a JPG, compress it only as much as the destination actually requires.
      </p>
      <p>
        <Link className="zd-blog-cta" href="/compression/jpg">
          Compress the converted JPG
        </Link>
      </p>
    </BlogArticle>
  );
}