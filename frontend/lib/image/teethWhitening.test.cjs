/* eslint-disable @typescript-eslint/no-require-imports -- Match the existing Node/TypeScript test harness. */
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText, file);
const { whitenPixel } = require('./teethWhitening.ts');

test('strong and mild yellow tones visibly reduce without producing flat white', () => {
  for (const original of [[230, 205, 65], [235, 225, 190]]) {
    const result = whitenPixel(...original, 1);
    assert.ok(result[2] - original[2] > 20);
    assert.ok(Math.min(result[0], result[1]) - result[2] < (Math.min(original[0], original[1]) - original[2]) / 2);
    assert.ok(result.every(v => v < 255));
  }
});
test('naturally white samples receive only a small adjustment', () => {
  const before = [240, 239, 235], after = whitenPixel(...before, 1);
  assert.ok(after.every((v, i) => Math.abs(v - before[i]) < 6));
});
test('red lips, warm skin, deep shadows and saturated backgrounds are protected', () => {
  for (const pixel of [[190, 75, 90], [220, 145, 110], [20, 18, 15], [40, 180, 75], [50, 75, 190]]) {
    assert.deepEqual(whitenPixel(...pixel, 1), pixel);
  }
});
test('coverage and intensity are monotonic; zero coverage preserves the source', () => {
  const pixel = [230, 205, 65];
  assert.deepEqual(whitenPixel(...pixel, 0), pixel);
  assert.ok(whitenPixel(...pixel, .5)[2] > pixel[2]);
  assert.ok(whitenPixel(...pixel, 1)[2] > whitenPixel(...pixel, .5)[2]);
});
test('luminance texture is retained instead of replacing every pixel with one colour', () => {
  const shadow = whitenPixel(125, 115, 75, 1), light = whitenPixel(235, 225, 180, 1);
  assert.ok(light[0] - shadow[0] > 70);
  assert.ok(light[2] - shadow[2] > 70);
});
