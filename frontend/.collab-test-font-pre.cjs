/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs');
const path = require('node:path');
const read = fs.readFileSync;
fs.readFileSync = function(file, ...args) {
  return read.call(this, file === '/zipdrop-review-inter.woff2'
    ? path.join(__dirname, 'public/fonts/editor/inter/Inter-opsz-wght.woff2') : file, ...args);
};
