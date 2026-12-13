import Link from "next/link";
export default function Page() {
  return (
    <main style={{ maxWidth: "800px", margin: "50px auto", padding: "20px" }}>
      <h1>Free WeTransfer Alternative for Fast File Sharing</h1>

      <p>
        ZipDrop is a free WeTransfer alternative that lets users share files
        and text through a 4-character code, with no account needed.
      </p>

      <h2>Features</h2>

      <ul>
        <li>No registration</li>
        <li>No compression, so quality is preserved</li>
        <li>Cross-device sharing through a browser</li>
        <li>No fixed file-count limit per transfer</li>
        <li>Simple user interface</li>
      </ul>

      <h2>Why choose ZipDrop?</h2>

      <p>
        ZipDrop focuses on simplicity. Upload a file, receive a code, and open it
        on another device.
      </p>
      <div className="mt-10">
  <Link
    href="/"
    className="zd-blog-cta"
  >
    Try ZipDrop Now
  </Link>
</div>
    </main>
    
  );
}