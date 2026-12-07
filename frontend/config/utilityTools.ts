export const utilityRoot = "/conversion/utility-tools";

export const utilityTools = ([
  {id:"base64-encode", title:"Base64 Encoder", description:"Encode Unicode text or a file to Base64 in your browser.",
    tip:"Base64 is reversible. Use the URL-safe alphabet for links and standard Base64 for data URIs."},
  {id:"base64-decode", title:"Base64 Decoder", description:"Decode Base64 or a data URI to UTF-8 text or a downloadable file.",
    tip:"Use File mode to keep binary bytes intact. Enable URL-safe Base64 for inputs with hyphens, underscores, or omitted padding."},
  {id:"url-encode", title:"URL Encoder", description:"Percent-encode text, query values or a full URL in your browser.",
    tip:"Encode a query value before inserting it into a URL. Encoding existing escapes again changes % into %25."},
  {id:"url-decode", title:"URL Decoder", description:"Decode percent escapes or inspect query parameters without opening the URL.",
    tip:"Only turn plus signs into spaces for form data. Use repeated decoding for values encoded more than once."},
  {id:"password-generator", title:"Password Generator", description:"Generate random passwords or passphrases privately in your browser.",
    tip:"Use a unique password for every account. Add more characters or words to increase the number of possible results."},
  {id:"file-hash",title:"File Hash Generator",description:"Calculate SHA and MD5 file checksums in your browser.",
    tip:"Use SHA-256 to compare a file with the publisher’s checksum. MD5 and SHA-1 are unsuitable for security-sensitive verification."},
  {id:"file-type-detector",slug:"file-type",title:"File Type Detector",description:"Inspect a file’s binary signature and compare it with the filename extension.",
    tip:"An extension mismatch can indicate a renamed file. Signature detection is not malware scanning or a security guarantee."},
  {id:"metadata-viewer",slug:"metadata",title:"Metadata Viewer",description:"Inspect metadata in images, PDFs and DOCX files in your browser.",
    tip:"Camera details, author names and GPS coordinates can identify people and places. GPS values are hidden until you reveal them."},
  {id:"qr-generator",title:"QR Code Generator",description:"Create downloadable QR codes for links, Wi-Fi, contacts, events and more.",
    tip:"Use a dark foreground, a light background and a quiet margin. Anyone who scans a Wi-Fi QR can read its connection details."},
] as const).map(tool => {
  const slug="slug" in tool?tool.slug:tool.id;
  return {...tool,slug,href:`${utilityRoot}/${slug}`};
});

export const utilityRecommendations: Record<string, string[]> = {
  "base64-encode":["base64-decode","url-encode","url-decode","password-generator"],
  "base64-decode":["base64-encode","url-decode","url-encode","password-generator"],
  "url-encode":["url-decode","base64-encode","base64-decode","password-generator"],
  "url-decode":["url-encode","base64-decode","base64-encode","password-generator"],
  "password-generator":["base64-encode","base64-decode","url-encode","url-decode"],
  "file-hash":["file-type-detector","metadata-viewer","base64-encode","base64-decode"],
  "file-type-detector":["file-hash","metadata-viewer","base64-encode","base64-decode"],
  "metadata-viewer":["file-type-detector","file-hash","base64-encode","qr-generator"],
  "qr-generator":["password-generator","url-encode","url-decode","base64-encode"],
};
