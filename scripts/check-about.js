const fs = require('fs');
const html = fs.readFileSync('D:\\Projects\\ZipDrop\\frontend\\.next\\server\\app\\about.html', 'utf8');
const ldjsonMatches = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g);
console.log('JSON-LD blocks:', ldjsonMatches ? ldjsonMatches.length : 0);
if (ldjsonMatches) {
  ldjsonMatches.forEach((block, i) => {
    try {
      const json = JSON.parse(block.replace('<script type="application/ld+json">', '').replace('</script>', ''));
      console.log('Block', i+1, 'type:', JSON.stringify(json['@type'] || (json['@graph'] ? json['@graph'].map(g => g['@type']) : 'unknown')));
      if (json['@type'] === 'AboutPage') {
        console.log('  mainEntity:', json.mainEntity?.['@type']);
        console.log('  breadcrumb:', json.breadcrumb?.['@type']);
      }
    } catch(e) {
      console.log('Block', i+1, 'PARSE ERROR');
    }
  });
}