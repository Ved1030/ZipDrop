const { FILE_SIZE_LIMITS: C } = require('../converters/types');
const { COMPRESSION_FILE_SIZE_LIMITS: Z } = require('../compression/types');
const EDITOR_UPLOAD_BYTES = 25_000_000;
const BACKGROUND_UPLOAD_BYTES = 20 * 1024 * 1024;

function buildUploadPolicies({ maxFileSize, mergeFileCount }) {
  const policies = {};
  const add = (paths, fileBytes, files = 1, mode = 'buffer', totalBytes = fileBytes * files, extra = {}) => {
    for (const route of paths.split(' ')) policies[route] = { fileBytes, files, totalBytes, mode, fields: 32, fieldBytes: 1024 * 1024, ...extra };
  };
  add('/resend /convert-pdf-to-docx', maxFileSize, 1, 'path');
  add('/editor/import/docx /editor/import/export', EDITOR_UPLOAD_BYTES, 1, 'path');
  add('/pdf/protect /pdf/unlock', C.pdf, 1, 'path', C.pdf, { fields: 1, fieldBytes: 4096 });
  add('/pdf/merge', C.pdf, mergeFileCount);
  add('/pdf/split /pdf/organize', C.pdf);
  add('/image-tools/remove-background', BACKGROUND_UPLOAD_BYTES, 1, 'path');
  add('/convert/pdf-to-word /convert/pdf-to-jpg /convert/pdf-to-png /convert/pdf-to-excel /convert/pdf-to-powerpoint /convert/pdf-to-text /convert/pdf-to-html /convert/pdf-to-pdfa', C.pdf);
  add('/convert/word-to-pdf /convert/excel-to-pdf /convert/powerpoint-to-pdf /convert/word-to-text /convert/word-to-html /convert/excel-to-csv', C.office);
  // These formats inherit default (100 MiB), not the smaller numbers in old comments.
  add('/convert/text-to-pdf /convert/html-to-pdf /convert/csv-to-excel /convert/rtf-to-word', C.default);
  add('/convert/jpg-to-pdf /convert/png-to-pdf /convert/jpg-to-png /convert/png-to-jpg /convert/webp-to-jpg /convert/jpg-to-webp /convert/png-to-webp /convert/svg-to-png', C.image);
  add('/convert/images-to-pdf', C.image, 20);
  add('/compress/pdf', Z.pdf);
  add('/compress/jpg /compress/png /compress/webp', Z.image);
  // Keep bulk's existing partial-failure behaviour for individual images over 50 MiB.
  add('/compress/images/bulk', Z.bulk, 50, 'buffer', Z.bulk);
  return policies;
}
module.exports = { buildUploadPolicies, EDITOR_UPLOAD_BYTES, BACKGROUND_UPLOAD_BYTES };
