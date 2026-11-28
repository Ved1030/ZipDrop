const fs = require('fs');
const html = fs.readFileSync('D:\\Projects\\ZipDrop\\frontend\\.next\\server\\app\\index.html', 'utf8');

const metaMatch = html.match(/<meta name="description" content="([^"]*)"/);
console.log('Description:', metaMatch ? metaMatch[1] : 'NOT FOUND');

const canonicalMatch = html.match(/<link rel="canonical" href="([^"]*)"/);
console.log('Canonical:', canonicalMatch ? canonicalMatch[1] : 'NOT FOUND');

const ogTitleMatch = html.match(/<meta property="og:title" content="([^"]*)"/);
console.log('OG Title:', ogTitleMatch ? ogTitleMatch[1] : 'NOT FOUND');

const ogSiteNameMatch = html.match(/<meta property="og:site_name" content="([^"]*)"/);
console.log('OG Site Name:', ogSiteNameMatch ? ogSiteNameMatch[1] : 'NOT FOUND');

const ldjsonMatches = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g);
console.log('JSON-LD blocks:', ldjsonMatches ? ldjsonMatches.length : 0);
if (ldjsonMatches) {
  ldjsonMatches.forEach((block, i) => {
    try {
      const json = JSON.parse(block.replace('<script type="application/ld+json">', '').replace('</script>', ''));
      console.log('Block', i+1, 'type:', json['@type'] || (json['@graph'] ? json['@graph'].map(g => g['@type']) : 'unknown'));
    } catch(e) {
      console.log('Block', i+1, 'PARSE ERROR');
    }
  });
}