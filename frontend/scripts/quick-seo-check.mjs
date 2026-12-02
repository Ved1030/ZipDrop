const BASE = "http://localhost:3000";
const urls = [
  "/",
  "/compression/pdf",
  "/compress-pdf-under-50kb",
  "/compress-pdf-under-100kb",
  "/compress-pdf-under-200kb",
  "/compress-pdf-under-500kb",
  "/compress-image-to-50kb",
  "/compress-image-to-100kb",
  "/compress-image-to-200kb",
  "/editor",
  "/blog/phone-to-pc-file-transfer",
  "/blog/online-clipboard",
  "/blog/online-clipboard-alternatives",
  "/blog/online-clipboard-without-login",
  "/blog/file-transfer-without-usb",
  "/blog/mobile-to-pc-file-transfer",
  "/sitemap.xml",
];

async function check() {
  for (const p of urls) {
    const res = await fetch(BASE + p);
    const html = await res.text();
    const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || "";
    const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "";
    const canon = (html.match(/<link rel="canonical" href="([^"]*)"/) || [])[1] || "";
    const h1 = (html.match(/<h1[\s>]/g) || []).length;
    const noindex = /<meta name="robots" content="[^"]*noindex/.test(html);
    const flags = [];
    if (res.status !== 200) flags.push("status " + res.status);
    if (!title) flags.push("no title"); else if (title.length > 60) flags.push("title " + title.length);
    if (!desc) flags.push("no description"); else if (desc.length > 155) flags.push("desc " + desc.length);
    if (!canon.startsWith("https://www.getzipdrop.com")) flags.push("bad canonical: " + canon);
    if (h1 !== 1) flags.push("h1 x" + h1);
    if (noindex) flags.push("NOINDEX");
    console.log(p, "|", res.status, "|", "title:", title.length, "|", "desc:", desc.length, "|", "h1:", h1, "|", flags.join(", "));
  }
}

check();