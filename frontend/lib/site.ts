export const SITE_URL = "https://www.getzipdrop.com";
export const canonicalUrl = (path = "/") => new URL(path, SITE_URL).toString();
export const SITE_NAME = "ZipDrop";
export const SITE_TITLE = "ZipDrop – Free File Sharing, PDF, Image & Conversion Tools";
export const SITE_DESCRIPTION =
  "Share files with a 4-character alphanumeric code, convert documents, compress PDFs and images, remove image backgrounds, and edit files online with ZipDrop. No sign-up required.";
export const BRAND_DESCRIPTION =
  "ZipDrop is a free browser-based file-sharing and file utility platform available at getzipdrop.com. It allows users to transfer files and text between devices using a four-character alphanumeric code, convert documents and images, compress PDF and image files, remove image backgrounds, and edit supported documents online without installing software.";
export const OG_IMAGE = "/og-image.png";
export const CONTACT_EMAIL = "mehtaved12@gmail.com";
export const GITHUB_URL = "https://github.com/Ved1030";

export const LINKEDIN = {
  ved: "https://www.linkedin.com/in/ved140609/",
  virti: "https://www.linkedin.com/in/virti-panchamia-57a6b82a7/",
};

export const AUTHORS = [
  { name: "Ved Mehta", linkedin: LINKEDIN.ved },
  { name: "Virti Panchamia", linkedin: LINKEDIN.virti },
];

export const MAX_FILES_PER_TRANSFER = 10;