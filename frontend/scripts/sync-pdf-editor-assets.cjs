/* eslint-disable @typescript-eslint/no-require-imports -- Standalone Node asset-copy script. */
/* Local copies from the already-installed PDF.js package. No network or dependency installation. */
const fs=require('fs'),path=require('path');const root=path.resolve(__dirname,'..'),source=path.join(root,'node_modules/pdfjs-dist'),target=path.join(root,'public/pdfjs');const ofl=process.argv.includes('--include-ofl');
fs.mkdirSync(target,{recursive:true});fs.copyFileSync(path.join(source,'build/pdf.worker.min.mjs'),path.join(target,'pdf.worker.min.mjs'));fs.copyFileSync(path.join(source,'LICENSE'),path.join(target,'LICENSE'));
for(const dir of ['cmaps','standard_fonts','wasm','iccs'])fs.cpSync(path.join(source,dir),path.join(target,dir),{recursive:true,filter:p=>{const name=path.basename(p);return !name.startsWith('quickjs')&&(ofl||(!name.startsWith('Liberation')&&name!=='LICENSE_LIBERATION'));}});
fs.copyFileSync(path.join(root,'node_modules/pdf-lib/LICENSE.md'),path.join(target,'LICENSE_PDF_LIB'));
fs.writeFileSync(path.join(target,'LICENSE_JSZIP_MIT'),fs.readFileSync(path.join(root,'node_modules/jszip/LICENSE.markdown'),'utf8').split('GPL version 3')[0]);
console.log(`PDF.js assets copied locally; OFL fonts ${ofl?'included':'not copied (approval pending)'}.`);
