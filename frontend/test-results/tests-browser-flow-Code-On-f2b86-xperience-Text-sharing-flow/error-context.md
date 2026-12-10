# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: tests\browser-flow.spec.js >> Code-Only Browser Experience >> Text sharing flow
- Location: tests\browser-flow.spec.js:143:3

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.fill: Test timeout of 30000ms exceeded.
Call log:
  - waiting for locator('textarea.neon-textarea')

```

# Page snapshot

```yaml
- generic [ref=e1]:
  - banner [ref=e2]:
    - navigation "Main navigation" [ref=e3]:
      - link "ZipDrop home" [ref=e4] [cursor=pointer]:
        - /url: /
        - img "ZipDrop" [ref=e5]
      - generic [ref=e6]:
        - link "Home" [ref=e7] [cursor=pointer]:
          - /url: /
        - button "Tools" [ref=e9]
        - link "Share" [ref=e12] [cursor=pointer]:
          - /url: /#share-receive
        - link "Editor" [ref=e13] [cursor=pointer]:
          - /url: /editor
        - link "About" [ref=e14] [cursor=pointer]:
          - /url: /about
      - generic [ref=e15]:
        - link "Help" [ref=e16] [cursor=pointer]:
          - /url: mailto:getzipdrop@gmail.com?subject=ZipDrop%20Help
        - link "Get Started" [ref=e17] [cursor=pointer]:
          - /url: /#share-receive
        - button "Open menu" [ref=e20]
  - main [ref=e22]:
    - generic [ref=e23]:
      - generic [ref=e24]: Free · No sign-up · No watermark
      - img "ZipDrop" [ref=e25]
      - heading "Free Online File Sharing, PDF, Image & Document Tools" [level=1] [ref=e26]
      - paragraph [ref=e27]: Share files with a 4-character code, convert documents, compress PDFs and images, remove image backgrounds, and edit files online with ZipDrop. No sign-up required.
      - paragraph [ref=e28]: Transfer files from phone to computer, or between any supported devices, using just a browser.
      - navigation "Popular ZipDrop tools" [ref=e29]:
        - link "File converter" [ref=e30] [cursor=pointer]:
          - /url: /conversion
        - link "PDF to Word" [ref=e31] [cursor=pointer]:
          - /url: /conversion/pdf-to-word
        - link "Compress PDF" [ref=e32] [cursor=pointer]:
          - /url: /compression/pdf
        - link "Background remover" [ref=e33] [cursor=pointer]:
          - /url: /image-tools/background-remover
    - generic [ref=e34]:
      - generic [ref=e35]:
        - generic [ref=e36]:
          - generic [ref=e42]:
            - heading "Share" [level=2] [ref=e43]
            - paragraph [ref=e44]: Upload files or text and get a 4-character code
          - generic [ref=e45]: No Login
        - generic [ref=e46]:
          - button "Upload Files" [ref=e47]
          - button "Share Text" [active] [ref=e51]
        - generic [ref=e55]:
          - generic [ref=e56] [cursor=pointer]:
            - paragraph [ref=e61]: Drag & drop files here
            - paragraph [ref=e62]: or click to browse · up to 1 GB per file
          - button "Upload & Share" [disabled] [ref=e63]
      - generic [ref=e67]:
        - generic [ref=e68]:
          - generic [ref=e74]:
            - generic [ref=e75]: Receive
            - generic [ref=e76]: Enter a code to retrieve
          - generic [ref=e77]: Code Access
        - paragraph [ref=e78]:
          - text: Enter the
          - strong [ref=e79]: 4-character code
          - text: from the sender
        - generic [ref=e80]:
          - generic [ref=e81]:
            - textbox [ref=e82]
            - generic: "-"
          - generic [ref=e83]:
            - textbox [ref=e84]
            - generic: "-"
          - generic [ref=e85]:
            - textbox [ref=e86]
            - generic: "-"
          - generic [ref=e87]:
            - textbox [ref=e88]
            - generic: "-"
        - button "Receive" [disabled] [ref=e89]
    - generic [ref=e93]:
      - heading "How ZipDrop Works" [level=2] [ref=e94]
      - generic [ref=e95]:
        - generic [ref=e101]:
          - text: "01"
          - heading "Upload or Select" [level=3] [ref=e102]
          - paragraph [ref=e103]: Drop files, paste text, or choose a conversion tool.
        - generic [ref=e110]:
          - text: "02"
          - heading "Get Code or Convert" [level=3] [ref=e111]
          - paragraph [ref=e112]: Receive a 4-character share code or start the conversion.
        - generic [ref=e117]:
          - text: "03"
          - heading "Receive, Edit, Download" [level=3] [ref=e118]
          - paragraph [ref=e119]: Enter the code on any device to get files, edit documents, or download converted results.
    - generic [ref=e121]:
      - generic [ref=e127]:
        - paragraph [ref=e128]: Fast Transfer
        - paragraph [ref=e129]: Share files with a 4-character code instead of an account.
      - generic [ref=e135]:
        - paragraph [ref=e136]: No Sign-up
        - paragraph [ref=e137]: Use available features without creating an account.
      - generic [ref=e143]:
        - paragraph [ref=e144]: Works Across Networks
        - paragraph [ref=e145]: Files are retrieved over the internet, not just the same Wi-Fi.
      - generic [ref=e150]:
        - paragraph [ref=e151]: Cross-Device
        - paragraph [ref=e152]: Works across supported phones, tablets and computers.
    - generic [ref=e153]:
      - generic [ref=e154]:
        - heading "Explore ZipDrop Tools" [level=2] [ref=e155]
        - paragraph [ref=e156]: Everything you need to share, convert, compress, edit and manage your files.
      - generic [ref=e157]:
        - link [ref=e158] [cursor=pointer]:
          - /url: /conversion#pdf-conversions
          - generic [ref=e159]:
            - heading "PDF Tools" [level=3] [ref=e164]
            - paragraph [ref=e165]: Merge, split, organize and compress PDF pages.
        - link [ref=e169] [cursor=pointer]:
          - /url: /conversion#office-to-pdf
          - generic [ref=e170]:
            - heading "Document Tools" [level=3] [ref=e174]
            - paragraph [ref=e175]: Convert and edit supported Word, Excel and PowerPoint documents.
        - link [ref=e179] [cursor=pointer]:
          - /url: /conversion#image-conversions
          - generic [ref=e180]:
            - heading "Image Tools" [level=3] [ref=e186]
            - paragraph [ref=e187]: Remove image backgrounds and convert between supported image formats.
        - link [ref=e191] [cursor=pointer]:
          - /url: /compression
          - generic [ref=e192]:
            - heading "Compression Tools" [level=3] [ref=e197]
            - paragraph [ref=e198]: Compress PDFs and JPG, PNG and WEBP images.
        - link [ref=e202] [cursor=pointer]:
          - /url: /conversion
          - generic [ref=e203]:
            - heading "Conversion Tools" [level=3] [ref=e208]
            - paragraph [ref=e209]: Convert PDFs, Office documents, images and other supported formats.
        - link [ref=e213] [cursor=pointer]:
          - /url: /#share-receive
          - generic [ref=e214]:
            - heading "Text Sharing" [level=3] [ref=e218]
            - paragraph [ref=e219]: Share text between devices with the same 4-character code.
        - link [ref=e223] [cursor=pointer]:
          - /url: /blog
          - generic [ref=e224]:
            - heading "Blog & Guides" [level=3] [ref=e228]
            - paragraph [ref=e229]: Read practical guides for sharing, converting and compressing files.
        - link [ref=e233] [cursor=pointer]:
          - /url: /editor
          - generic [ref=e234]:
            - heading "Online Editor" [level=3] [ref=e241]
            - paragraph [ref=e242]: Edit supported Word documents in the browser.
    - generic [ref=e246]:
      - generic [ref=e247]:
        - heading "Popular Online File Tools" [level=2] [ref=e248]
        - paragraph [ref=e249]: Use ZipDrop tools at www.getzipdrop.com to convert files, compress PDFs and images, share files, and remove backgrounds — no account required.
      - generic [ref=e250]:
        - link [ref=e251] [cursor=pointer]:
          - /url: /conversion/pdf-to-word
          - generic [ref=e252]:
            - heading "PDF to Word" [level=3] [ref=e257]
            - paragraph [ref=e258]: Convert PDF to editable DOCX with Editable or Visual Fidelity mode
        - link [ref=e263] [cursor=pointer]:
          - /url: /conversion/word-to-pdf
          - generic [ref=e264]:
            - heading "Word to PDF" [level=3] [ref=e270]
            - paragraph [ref=e271]: Convert DOCX/DOC to PDF preserving formatting
        - link [ref=e276] [cursor=pointer]:
          - /url: /compression/pdf
          - generic [ref=e277]:
            - heading "Compress PDF" [level=3] [ref=e282]
            - paragraph [ref=e283]: Reduce PDF size with Low, Recommended or High compression
        - link [ref=e288] [cursor=pointer]:
          - /url: /compression/jpg
          - generic [ref=e289]:
            - heading "Compress JPG" [level=3] [ref=e293]
            - paragraph [ref=e294]: Reduce JPG file size with quality control
        - link [ref=e299] [cursor=pointer]:
          - /url: /conversion/png-to-jpg
          - generic [ref=e300]:
            - heading "PNG to JPG" [level=3] [ref=e307]
            - paragraph [ref=e308]: Convert PNG images to JPG with adjustable quality
        - link [ref=e313] [cursor=pointer]:
          - /url: /conversion/pdf-to-jpg
          - generic [ref=e314]:
            - heading "PDF to JPG" [level=3] [ref=e321]
            - paragraph [ref=e322]: Rasterize PDF pages to high-quality JPG images
        - link [ref=e327] [cursor=pointer]:
          - /url: /conversion/jpg-to-pdf
          - generic [ref=e328]:
            - heading "JPG to PDF" [level=3] [ref=e335]
            - paragraph [ref=e336]: Convert JPG images to PDF documents
        - link [ref=e341] [cursor=pointer]:
          - /url: /conversion/images-to-pdf
          - generic [ref=e342]:
            - heading "Images to PDF" [level=3] [ref=e347]
            - paragraph [ref=e348]: Combine multiple images into a single PDF
        - link [ref=e353] [cursor=pointer]:
          - /url: /image-tools/background-remover
          - generic [ref=e354]:
            - heading "Background Remover" [level=3] [ref=e359]
            - paragraph [ref=e360]: Remove JPG, PNG or WEBP backgrounds to a transparent PNG
    - generic [ref=e365]:
      - heading "Everything You Need to Work with Files" [level=2] [ref=e367]
      - generic [ref=e368]:
        - link [ref=e369] [cursor=pointer]:
          - /url: /#share-receive
          - generic [ref=e370]:
            - heading "File Sharing" [level=3] [ref=e375]
            - paragraph [ref=e376]: Transfer files between devices using a four-digit code.
        - link [ref=e377] [cursor=pointer]:
          - /url: /conversion
          - generic [ref=e378]:
            - heading "Document Conversion" [level=3] [ref=e385]
            - paragraph [ref=e386]: Convert supported PDF and Office documents.
        - link [ref=e387] [cursor=pointer]:
          - /url: /compression
          - generic [ref=e388]:
            - heading "File Compression" [level=3] [ref=e393]
            - paragraph [ref=e394]: Reduce the size of supported PDFs and images.
        - link [ref=e395] [cursor=pointer]:
          - /url: /image-tools/background-remover
          - generic [ref=e396]:
            - heading "Image Background Removal" [level=3] [ref=e401]
            - paragraph [ref=e402]: Remove image backgrounds and create transparent images.
    - generic [ref=e403]:
      - generic [ref=e404]:
        - heading "Supported File Formats" [level=2] [ref=e405]
        - paragraph [ref=e406]: Explore the file formats supported by ZipDrop online tools.
      - generic [ref=e407]:
        - link "PDF Documents Portable Document Format files .pdf .pdf/a" [ref=e408] [cursor=pointer]:
          - /url: /conversion?category=pdf-tools
          - generic [ref=e409]:
            - generic [ref=e415]:
              - heading "PDF Documents" [level=3] [ref=e416]
              - paragraph [ref=e417]: Portable Document Format files
            - generic [ref=e418]:
              - generic [ref=e419]: .pdf
              - generic [ref=e420]: .pdf/a
        - link "Office Documents Word processing documents .docx .doc .rtf .txt" [ref=e421] [cursor=pointer]:
          - /url: /conversion?category=document-tools
          - generic [ref=e422]:
            - generic [ref=e429]:
              - heading "Office Documents" [level=3] [ref=e430]
              - paragraph [ref=e431]: Word processing documents
            - generic [ref=e432]:
              - generic [ref=e433]: .docx
              - generic [ref=e434]: .doc
              - generic [ref=e435]: .rtf
              - generic [ref=e436]: .txt
        - link "Spreadsheets Excel and CSV data files .xlsx .xls .csv" [ref=e437] [cursor=pointer]:
          - /url: /conversion?category=document-tools
          - generic [ref=e438]:
            - generic [ref=e444]:
              - heading "Spreadsheets" [level=3] [ref=e445]
              - paragraph [ref=e446]: Excel and CSV data files
            - generic [ref=e447]:
              - generic [ref=e448]: .xlsx
              - generic [ref=e449]: .xls
              - generic [ref=e450]: .csv
        - link "Presentations PowerPoint slide decks .pptx .ppt" [ref=e451] [cursor=pointer]:
          - /url: /conversion?category=document-tools
          - generic [ref=e452]:
            - generic [ref=e458]:
              - heading "Presentations" [level=3] [ref=e459]
              - paragraph [ref=e460]: PowerPoint slide decks
            - generic [ref=e461]:
              - generic [ref=e462]: .pptx
              - generic [ref=e463]: .ppt
        - link "Images Raster and vector image formats .jpg .png .webp .svg" [ref=e464] [cursor=pointer]:
          - /url: /conversion?category=image-tools
          - generic [ref=e465]:
            - generic [ref=e472]:
              - heading "Images" [level=3] [ref=e473]
              - paragraph [ref=e474]: Raster and vector image formats
            - generic [ref=e475]:
              - generic [ref=e476]: .jpg
              - generic [ref=e477]: .png
              - generic [ref=e478]: .webp
              - generic [ref=e479]: .svg
        - link "Compression Compress PDFs and images .pdf .jpg .png .webp" [ref=e480] [cursor=pointer]:
          - /url: /compression
          - generic [ref=e481]:
            - generic [ref=e487]:
              - heading "Compression" [level=3] [ref=e488]
              - paragraph [ref=e489]: Compress PDFs and images
            - generic [ref=e490]:
              - generic [ref=e491]: .pdf
              - generic [ref=e492]: .jpg
              - generic [ref=e493]: .png
              - generic [ref=e494]: .webp
    - generic [ref=e495]:
      - generic [ref=e496]:
        - heading "Learn How to Work with Your Files" [level=2] [ref=e497]
        - paragraph [ref=e498]: Simple guides to help you share, convert and manage files online.
      - generic [ref=e499]:
        - link [ref=e500] [cursor=pointer]:
          - /url: /blog/how-to-transfer-files-phone-to-laptop
          - generic [ref=e501]:
            - heading "How to Transfer Files Between Your Phone and Laptop" [level=3] [ref=e505]
            - paragraph [ref=e506]: Learn the simplest way to move photos, documents, and files between your phone and laptop without cables, cloud storage, or accounts.
            - generic [ref=e507]: Read guide
        - link [ref=e510] [cursor=pointer]:
          - /url: /conversion/pdf-to-word
          - generic [ref=e511]:
            - heading "Convert PDF to Word Online" [level=3] [ref=e516]
            - paragraph [ref=e517]: Upload a PDF, choose Editable or Visual Fidelity mode, and download the converted DOCX file.
            - generic [ref=e518]: Read guide
        - link [ref=e521] [cursor=pointer]:
          - /url: /compression
          - generic [ref=e522]:
            - heading "Compress PDF, JPG, PNG and WEBP Files" [level=3] [ref=e527]
            - paragraph [ref=e528]: Reduce file sizes with adjustable quality settings and download the compressed result.
            - generic [ref=e529]: Read guide
    - region "Frequently Asked Questions" [ref=e532]:
      - generic [ref=e533]:
        - generic [ref=e534]:
          - paragraph [ref=e535]: HELP & SUPPORT
          - heading "Frequently Asked Questions" [level=2] [ref=e536]
          - paragraph [ref=e537]: Everything you need to know about sharing, converting, compressing and managing your files with ZipDrop.
        - generic [ref=e538]:
          - article [ref=e539]:
            - heading [level=3] [ref=e540]:
              - button "What is ZipDrop?" [ref=e541]
          - article [ref=e544]:
            - heading [level=3] [ref=e545]:
              - button "Is ZipDrop free to use?" [ref=e546]
          - article [ref=e549]:
            - heading [level=3] [ref=e550]:
              - button "Do I need to create an account?" [ref=e551]
          - article [ref=e554]:
            - heading [level=3] [ref=e555]:
              - button "How does four-character code file sharing work?" [ref=e556]
          - article [ref=e559]:
            - heading [level=3] [ref=e560]:
              - button "Can I transfer files between my phone and laptop?" [ref=e561]
          - article [ref=e564]:
            - heading [level=3] [ref=e565]:
              - button "Can I convert PDF to Word using ZipDrop?" [ref=e566]
          - article [ref=e569]:
            - heading [level=3] [ref=e570]:
              - button "Can I compress PDF files under 100 KB or 200 KB?" [ref=e571]
          - article [ref=e574]:
            - heading [level=3] [ref=e575]:
              - button "Can I compress JPG, PNG, and WEBP images?" [ref=e576]
          - article [ref=e579]:
            - heading [level=3] [ref=e580]:
              - button "Can I remove an image background online?" [ref=e581]
          - article [ref=e584]:
            - heading [level=3] [ref=e585]:
              - button "Can I edit PDF and Word documents online?" [ref=e586]
          - article [ref=e589]:
            - heading [level=3] [ref=e590]:
              - button "Does ZipDrop work on mobile devices?" [ref=e591]
          - article [ref=e594]:
            - heading [level=3] [ref=e595]:
              - button "How does ZipDrop handle uploaded files?" [ref=e596]
        - generic [ref=e599]:
          - paragraph [ref=e600]: Still have questions? We're here to help.
          - link "Contact Us" [ref=e601] [cursor=pointer]:
            - /url: /contact
  - contentinfo [ref=e602]:
    - generic [ref=e603]:
      - generic [ref=e604]:
        - generic [ref=e605]:
          - img "ZipDrop" [ref=e607]
          - paragraph [ref=e608]: ZipDrop is a free browser-based file-sharing and file utility platform available at getzipdrop.com. It allows users to transfer files and text between devices using a four-character code, convert documents and images, compress PDF and image files, remove image backgrounds, and edit supported documents online without installing software.
          - link "Send feedback" [ref=e609] [cursor=pointer]:
            - /url: mailto:getzipdrop@gmail.com?subject=ZipDrop%20feedback
        - navigation "Tools" [ref=e610]:
          - paragraph [ref=e611]: Tools
          - link "Conversion Tools" [ref=e612] [cursor=pointer]:
            - /url: /conversion
          - link "PDF Tools" [ref=e613] [cursor=pointer]:
            - /url: /conversion#pdf-conversions
          - link "Document Tools" [ref=e614] [cursor=pointer]:
            - /url: /conversion#office-to-pdf
          - link "Image Tools" [ref=e615] [cursor=pointer]:
            - /url: /conversion#image-conversions
          - link "Compression Tools" [ref=e616] [cursor=pointer]:
            - /url: /compression
          - link "Text Tools" [ref=e617] [cursor=pointer]:
            - /url: /conversion
          - link "Utility Tools" [ref=e618] [cursor=pointer]:
            - /url: /conversion
          - link "Online Editor" [ref=e619] [cursor=pointer]:
            - /url: /editor
          - link "Background Remover" [ref=e620] [cursor=pointer]:
            - /url: /image-tools/background-remover
        - navigation "Company" [ref=e621]:
          - paragraph [ref=e622]: Company
          - link "About" [ref=e623] [cursor=pointer]:
            - /url: /about
          - link "Contact" [ref=e624] [cursor=pointer]:
            - /url: /contact
          - link "Blog" [ref=e625] [cursor=pointer]:
            - /url: /blog
          - link "Send Feedback" [ref=e626] [cursor=pointer]:
            - /url: mailto:getzipdrop@gmail.com?subject=ZipDrop%20feedback
        - navigation "Legal" [ref=e627]:
          - paragraph [ref=e628]: Legal
          - link "Privacy Policy" [ref=e629] [cursor=pointer]:
            - /url: /privacy-policy
          - link "Terms of Use" [ref=e630] [cursor=pointer]:
            - /url: /terms
      - generic [ref=e631]:
        - paragraph [ref=e632]: © 2026 ZipDrop. All rights reserved.
        - paragraph [ref=e633]:
          - link "Feedback" [ref=e634] [cursor=pointer]:
            - /url: mailto:getzipdrop@gmail.com?subject=ZipDrop%20feedback
      - paragraph [ref=e635]: ZipDrop is an independent project and is not affiliated with Apple, Google, Microsoft, Snapdrop, or WeTransfer.
```

# Test source

```ts
  50  |   let pdfHash;
  51  | 
  52  |   test.beforeAll(() => {
  53  |     pdfBuffer = generateTestPdf();
  54  |     pdfHash = sha256(pdfBuffer);
  55  |   });
  56  | 
  57  |   test("File upload -> 4-char code -> download with SHA-256 verification", async ({ page, context }) => {
  58  |     // Step 1: Open homepage
  59  |     await page.goto(BASE_URL);
  60  |     await expect(page.locator("h1")).toContainText("File Sharing");
  61  | 
  62  |     // Step 2: Select a small PDF file
  63  |     // Use evaluate to set files on hidden input and trigger React change handler
  64  |     await page.evaluate(async (pdfBuffer) => {
  65  |       const input = document.querySelector('input[type=file]');
  66  |       if (!input) throw new Error('File input not found');
  67  |       
  68  |       // Create a File object from the buffer
  69  |       const blob = new Blob([new Uint8Array(pdfBuffer)], { type: 'application/pdf' });
  70  |       const file = new File([blob], 'test.pdf', { type: 'application/pdf' });
  71  |       
  72  |       // Create a DataTransfer to set files
  73  |       const dataTransfer = new DataTransfer();
  74  |       dataTransfer.items.add(file);
  75  |       input.files = dataTransfer.files;
  76  |       
  77  |       // Trigger the change event
  78  |       input.dispatchEvent(new Event('change', { bubbles: true }));
  79  |     }, Array.from(pdfBuffer));
  80  |     
  81  |     // Wait for the file to be processed and button to be enabled
  82  |     await page.waitForTimeout(1000);
  83  |     await expect(page.getByRole("button", { name: /Upload & Share/ })).toBeEnabled({ timeout: 10000 });
  84  | 
  85  |     // Step 3: Click Upload & Share
  86  |     await page.getByRole("button", { name: /Upload & Share/ }).click();
  87  | 
  88  |     // Step 4: Verify exactly four case-sensitive alphanumeric characters are generated
  89  |     await expect(page.locator(".code-digit")).toHaveCount(4, { timeout: 30000 });
  90  |     const codeDigits = await page.locator(".code-digit").allTextContents();
  91  |     const code = codeDigits.join("");
  92  |     expect(code).toMatch(/^[A-Za-z0-9]{4}$/);
  93  |     console.log(`Generated code: ${code}`);
  94  | 
  95  |     // Step 5: Verify expiry countdown is displayed
  96  |     await expect(page.locator("text=/Expires in/")).toBeVisible({ timeout: 5000 });
  97  | 
  98  |     // Step 6: Verify no decryption secret, secure link, QR code, E2EE badge, For Tools tab, manual decryption control
  99  |     await expect(page.locator("text=/secret/i")).not.toBeVisible();
  100 |     await expect(page.locator("text=/secure.*link/i")).not.toBeVisible();
  101 |     await expect(page.locator("text=/QR.*code/i")).not.toBeVisible();
  102 |     await expect(page.locator("text=/E2EE/i")).not.toBeVisible();
  103 |     await expect(page.locator("text=/For Tools/i")).not.toBeVisible();
  104 |     await expect(page.locator("text=/manual.*decrypt/i")).not.toBeVisible();
  105 | 
  106 |     // Step 7: Close sender browser context (simulate by navigating away)
  107 |     // We'll use a new context for the receiver
  108 | 
  109 |     // Step 8: Open completely separate browser context
  110 |     const receiverContext = await page.context().browser().newContext();
  111 |     const receiverPage = await receiverContext.newPage();
  112 | 
  113 |     // Step 9: Enter only the four-character code
  114 |     await receiverPage.goto(BASE_URL);
  115 |     const digitInputs = receiverPage.locator('input[id^="receive-digit-"]');
  116 |     for (let i = 0; i < 4; i++) {
  117 |       await digitInputs.nth(i).fill(code[i]);
  118 |     }
  119 | 
  120 |     // Step 10: Click Receive
  121 |     await receiverPage.getByRole("button", { name: /Receive/ }).click();
  122 | 
  123 |     // Step 11: Verify file is displayed and download
  124 |     await expect(receiverPage.locator("text=test.pdf")).toBeVisible({ timeout: 30000 });
  125 |     
  126 |     // Download the file - the Download link is an <a> tag with download attribute
  127 |     const downloadPromise = receiverPage.waitForEvent("download");
  128 |     // Click the Download link in the file card
  129 |     await receiverPage.locator('a:has-text("Download")').first().click();
  130 |     const download = await downloadPromise;
  131 |     
  132 |     const downloadedPath = await download.path();
  133 |     const downloadedBuffer = fs.readFileSync(downloadedPath);
  134 |     const downloadedHash = sha256(downloadedBuffer);
  135 |     
  136 |     // Step 12: Verify SHA-256 hash against original
  137 |     expect(downloadedHash).toBe(pdfHash);
  138 |     console.log(`SHA-256 verified: ${downloadedHash}`);
  139 | 
  140 |     await receiverContext.close();
  141 |   });
  142 | 
  143 |   test("Text sharing flow", async ({ page, context }) => {
  144 |     const testText = `Test text ${Date.now()} ${"x".repeat(1000)}`;
  145 |     
  146 |     // Sender: Share text
  147 |     await page.goto(BASE_URL);
  148 |     // Click the "Share Text" tab (not the button)
  149 |     await page.getByRole("button", { name: /Share Text/ }).first().click();
> 150 |     await page.locator("textarea.neon-textarea").fill(testText);
      |                                                  ^ Error: locator.fill: Test timeout of 30000ms exceeded.
  151 |     // Click the actual "Share Text" submit button
  152 |     await page.getByRole("button", { name: /Share Text/ }).last().click();
  153 |     
  154 |     await expect(page.locator(".code-digit")).toHaveCount(4, { timeout: 30000 });
  155 |     const codeDigits = await page.locator(".code-digit").allTextContents();
  156 |     const code = codeDigits.join("");
  157 |     expect(code).toMatch(/^[A-Za-z0-9]{4}$/);
  158 |     console.log(`Text share code: ${code}`);
  159 | 
  160 |     await expect(page.locator("text=/Expires in/")).toBeVisible();
  161 | 
  162 |     // Receiver: Enter code and receive
  163 |     const receiverContext = await page.context().browser().newContext();
  164 |     const receiverPage = await receiverContext.newPage();
  165 |     await receiverPage.goto(BASE_URL);
  166 |     
  167 |     const digitInputs = receiverPage.locator('input[id^="receive-digit-"]');
  168 |     for (let i = 0; i < 4; i++) {
  169 |       await digitInputs.nth(i).fill(code[i]);
  170 |     }
  171 |     await receiverPage.getByRole("button", { name: /Receive/ }).click();
  172 | 
  173 |     await expect(receiverPage.locator("text=RECEIVED TEXT")).toBeVisible({ timeout: 30000 });
  174 |     await expect(receiverPage.locator(`text=${testText}`)).toBeVisible({ timeout: 5000 });
  175 | 
  176 |     await receiverContext.close();
  177 |   });
  178 | 
  179 |   test("Multiple-file sharing with ZIP integrity", async ({ page, context }) => {
  180 |     const files = [
  181 |       { name: "alpha.txt", content: Buffer.from("alpha content\n".repeat(1000)) },
  182 |       { name: "beta.txt", content: Buffer.from("beta content\n".repeat(2000)) },
  183 |       { name: "gamma.txt", content: Buffer.from("gamma content\n".repeat(3000)) },
  184 |     ];
  185 |     
  186 |     const fileHashes = files.map(f => ({ name: f.name, hash: sha256(f.content) }));
  187 | 
  188 |     // Sender: Upload multiple files
  189 |     await page.goto(BASE_URL);
  190 |     // Use evaluate to set files on hidden input and trigger React change handler
  191 |     await page.evaluate(async (files) => {
  192 |       const input = document.querySelector('input[type=file]');
  193 |       if (!input) throw new Error('File input not found');
  194 |       
  195 |       const dataTransfer = new DataTransfer();
  196 |       for (const f of files) {
  197 |         const blob = new Blob([new Uint8Array(f.content)], { type: f.mimeType });
  198 |         const file = new File([blob], f.name, { type: f.mimeType });
  199 |         dataTransfer.items.add(file);
  200 |       }
  201 |       input.files = dataTransfer.files;
  202 |       input.dispatchEvent(new Event('change', { bubbles: true }));
  203 |     }, files.map(f => ({ name: f.name, mimeType: f.mimeType, content: Array.from(f.content) })));
  204 |     
  205 |     await page.waitForTimeout(1000);
  206 |     await expect(page.getByRole("button", { name: /Upload & Share/ })).toBeEnabled({ timeout: 10000 });
  207 |     
  208 |     await page.getByRole("button", { name: /Upload & Share/ }).click();
  209 |     await expect(page.locator(".code-digit")).toHaveCount(4, { timeout: 30000 });
  210 |     const codeDigits = await page.locator(".code-digit").allTextContents();
  211 |     const code = codeDigits.join("");
  212 |     console.log(`Multi-file code: ${code}`);
  213 | 
  214 |     // Receiver: Download ZIP and verify
  215 |     const receiverContext = await page.context().browser().newContext();
  216 |     const receiverPage = await receiverContext.newPage();
  217 |     await receiverPage.goto(BASE_URL);
  218 |     
  219 |     const digitInputs = receiverPage.locator('input[id^="receive-digit-"]');
  220 |     for (let i = 0; i < 4; i++) {
  221 |       await digitInputs.nth(i).fill(code[i]);
  222 |     }
  223 |     await receiverPage.getByRole("button", { name: /Receive/ }).click();
  224 | 
  225 |     await expect(receiverPage.locator("text=3 files received")).toBeVisible({ timeout: 30000 });
  226 |     
  227 |     // Download ZIP
  228 |     const downloadPromise = receiverPage.waitForEvent("download");
  229 |     await receiverPage.getByRole("button", { name: /Download All \(ZIP\)/ }).first().click();
  230 |     const download = await downloadPromise;
  231 |     
  232 |     const downloadedPath = await download.path();
  233 |     const zip = new AdmZip(downloadedPath);
  234 |     const zipEntries = zip.getEntries();
  235 |     
  236 |     expect(zipEntries.length).toBe(files.length);
  237 |     
  238 |     for (const entry of zipEntries) {
  239 |       const extracted = entry.getData();
  240 |       const original = files.find(f => f.name === entry.entryName);
  241 |       expect(original).toBeDefined();
  242 |       const extractedHash = sha256(extracted);
  243 |       expect(extractedHash).toBe(sha256(original.content));
  244 |       console.log(`ZIP entry ${entry.entryName} SHA-256 verified: ${extractedHash}`);
  245 |     }
  246 | 
  247 |     // Also test individual file downloads
  248 |     for (let i = 0; i < files.length; i++) {
  249 |       const individualDownloadPromise = receiverPage.waitForEvent("download");
  250 |       // Click the Download link for this specific file
```
