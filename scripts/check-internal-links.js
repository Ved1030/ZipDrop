const fs = require('fs');
const html = fs.readFileSync('D:\\Projects\\ZipDrop\\frontend\\.next\\server\\app\\conversion\\pdf-to-word.html', 'utf8');

const recMatch = html.match(/Recommended Tools/);
console.log('Recommended Tools section:', recMatch ? 'FOUND' : 'NOT FOUND');

const linkMatches = html.match(/href="\/conversion\/[^"]*"/g);
console.log('Internal conversion links:', linkMatches ? linkMatches.length : 0);
if (linkMatches) {
  console.log('Sample links:', linkMatches.slice(0, 5));
}

// Check for self-recommendation
const pdfToWordLinks = html.match(/href="\/conversion\/pdf-to-word"/g);
console.log('Self-reference links:', pdfToWordLinks ? pdfToWordLinks.length : 0);

// Check for duplicate recommendations
const allHrefs = html.match(/href="[^"]*"/g);
if (allHrefs) {
  const counts = {};
  allHrefs.forEach(h => counts[h] = (counts[h] || 0) + 1);
  const dupes = Object.entries(counts).filter(([k, v]) => v > 1);
  console.log('Duplicate hrefs:', dupes.length > 0 ? dupes : 'None');
}