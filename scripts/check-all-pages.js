const fs = require('fs');

function checkPage(pagePath, pageName) {
  try {
    const html = fs.readFileSync(`D:\\Projects\\ZipDrop\\frontend\\.next\\server\\app${pagePath}`, 'utf8');
    
    const titleMatch = html.match(/<title>([^<]*)<\/title>/);
    const metaMatch = html.match(/<meta name="description" content="([^"]*)"/);
    const canonicalMatch = html.match(/<link rel="canonical" href="([^"]*)"/);
    const ogTitleMatch = html.match(/<meta property="og:title" content="([^"]*)"/);
    const ogSiteNameMatch = html.match(/<meta property="og:site_name" content="([^"]*)"/);
    const ldjsonMatches = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g);
    
    console.log(`\n=== ${pageName} ===`);
    console.log('Title:', titleMatch ? titleMatch[1] : 'NOT FOUND');
    console.log('Description:', metaMatch ? metaMatch[1] : 'NOT FOUND');
    console.log('Canonical:', canonicalMatch ? canonicalMatch[1] : 'NOT FOUND');
    console.log('OG Title:', ogTitleMatch ? ogTitleMatch[1] : 'NOT FOUND');
    console.log('OG Site Name:', ogSiteNameMatch ? ogSiteNameMatch[1] : 'NOT FOUND');
    console.log('JSON-LD blocks:', ldjsonMatches ? ldjsonMatches.length : 0);
    if (ldjsonMatches) {
      ldjsonMatches.forEach((block, i) => {
        try {
          const json = JSON.parse(block.replace('<script type="application/ld+json">', '').replace('</script>', ''));
          const types = json['@type'] || (json['@graph'] ? json['@graph'].map(g => g['@type']) : 'unknown');
          console.log('  Block', i+1, 'type:', JSON.stringify(types));
        } catch(e) {
          console.log('  Block', i+1, 'PARSE ERROR');
        }
      });
    }
  } catch(e) {
    console.log(`\n=== ${pageName} ===`);
    console.log('ERROR:', e.message);
  }
}

checkPage('\\conversion.html', 'Conversion Category Page');
checkPage('\\conversion\\pdf-to-word.html', 'PDF to Word Tool');
checkPage('\\compression.html', 'Compression Category Page');
checkPage('\\compression\\pdf.html', 'Compress PDF Tool');
checkPage('\\image-tools\\background-remover.html', 'Background Remover Tool');
checkPage('\\editor.html', 'Editor Page');
checkPage('\\about.html', 'About Page');
checkPage('\\blog.html', 'Blog Page');