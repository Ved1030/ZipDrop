export const SITE_URL = "https://www.getzipdrop.com";
export const canonicalUrl = (path = "/") => new URL(path, SITE_URL).toString();
export const SITE_NAME = "ZipDrop";
export const SITE_TITLE = "ZipDrop – Free File Sharing, PDF, Image & Conversion Tools";
export const SITE_DESCRIPTION =
  "ZipDrop lets you share files with a 4-character code, convert documents, compress files and edit supported documents online. No sign-up required.";
export const BRAND_DESCRIPTION =
  "ZipDrop is a free browser-based file-sharing and file utility platform available at getzipdrop.com. Share files using a four-character code; server-stored shares expire after 15 minutes, while larger direct transfers remain active while the sender is connected. ZipDrop also converts documents and images, compresses PDFs and images, removes image backgrounds, and edits supported documents in the browser.";
export const FOOTER_DESCRIPTION =
  "ZipDrop is a free, browser-based file-sharing and file utility platform. Share files using a four-character code, convert documents and images, compress files, remove image backgrounds, and edit supported documents directly in your browser.";
export const OG_IMAGE = "/og-image.png";
export const CONTACT_EMAIL = "getzipdrop@gmail.com";
export const GITHUB_URL = "https://github.com/Ved1030";

export const LINKEDIN = {
  ved: "https://www.linkedin.com/in/ved140609/",
  virti: "https://www.linkedin.com/in/virti-panchamia-57a6b82a7/",
};

export const AUTHORS = [
  { name: "Ved Mehta", linkedin: LINKEDIN.ved },
  { name: "Virti Panchamia", linkedin: LINKEDIN.virti },
];
