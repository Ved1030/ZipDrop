/* eslint-disable @typescript-eslint/no-require-imports -- The test harness loads TypeScript through a CommonJS hook. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { test } = require("node:test");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS},
  }).outputText, filename);
};
const { FILE_LIMIT, BASE64_INPUT_LIMIT, URL_INPUT_LIMIT, processCodec, readTextFile, rasterMime } = require("./codec.ts");
const { defaultPasswordOptions, generatePassphrases, generatePasswords } = require("./password.ts");
const words = require("./eff-words.json");
const run = (id, input, options = {}, file) => processCodec({id,input,file,options:{
  mode:"text",urlSafe:false,wrap:false,dataUri:false,whitespace:true,plus:false,lines:false,repeat:false,...options,
}});

test("Base64 round trips Unicode, empty input, MIME data URIs and chunked wrapped output", async () => {
  for (const input of ["", "Café مرحبًا 🌎", "\uFEFFbom", "🌎".repeat(15000)]) {
    const encoded = await run("base64-encode", input, {wrap:true});
    assert.equal(encoded.text.replace(/\n/g, ""), Buffer.from(input).toString("base64"));
    assert.ok(encoded.text.split("\n").slice(0,-1).every(line => line.length === 76));
    assert.equal((await run("base64-decode",encoded.text)).text,input);
  }
  const uri = await run("base64-encode","é",{dataUri:true});
  assert.equal(uri.text,"data:text/plain;charset=utf-8;base64,w6k=");
  assert.equal((await run("base64-decode",uri.text)).text,"é");
  assert.equal((await run("base64-encode","?",{urlSafe:true,dataUri:true})).text,"Pw");
});

test("Base64 binary decoding validates alphabet, padding, padding bits, whitespace and UTF-8", async () => {
  assert.deepEqual((await run("base64-decode","_w",{urlSafe:true,mode:"file"})).bytes,Uint8Array.of(255));
  assert.equal((await run("base64-decode","Zg",{urlSafe:true})).text,"f");
  for (const value of ["_w","Zg","Zh==","Zm9=","a===","Zm=8","Zg==?","data:text/plain,hello"]) {
    await assert.rejects(run("base64-decode",value),/Base64/);
  }
  await assert.rejects(run("base64-decode","-+",{urlSafe:true}),/characters/);
  await assert.rejects(run("base64-decode","Z g==",{whitespace:false}),/characters/);
  await assert.rejects(run("base64-decode","/w=="),/UTF-8/);
  await assert.rejects(readTextFile(new File([Uint8Array.of(255)],"bad.txt"),100),/UTF-8/);
  assert.equal(rasterMime(Buffer.from("<svg onload='alert(1)'></svg>")),undefined);
  assert.equal(rasterMime(Buffer.from([137,80,78,71,13,10,26,10])),"image/png");
});

test("5 MB binary boundary round trips and oversized inputs or decoded bytes are rejected", async t => {
  const bytes = Buffer.alloc(FILE_LIMIT, 247);
  const start = performance.now();
  const encoded = await run("base64-encode","",{wrap:true},new File([bytes],"test.bin"));
  const encodedAt = performance.now();
  const decoded = await run("base64-decode",encoded.text,{mode:"file"});
  const decodedAt = performance.now();
  assert.deepEqual(Buffer.from(decoded.bytes),bytes);
  t.diagnostic(`5 MB codec CPU wall time: encode ${(encodedAt-start).toFixed(1)} ms, decode ${(decodedAt-encodedAt).toFixed(1)} ms`);
  await assert.rejects(run("base64-encode","",{},new File([bytes,Uint8Array.of(1)],"test.bin")),/5,000,000/);
  await assert.rejects(run("base64-encode","é".repeat(FILE_LIMIT/2+1)),/5,000,000/);
  await assert.rejects(run("base64-decode","A".repeat(BASE64_INPUT_LIMIT+1)),/7,000,000/);
  await assert.rejects(run("base64-decode",Buffer.alloc(FILE_LIMIT+1).toString("base64"),{mode:"file"}),/Decoded data exceeds/);
});

test("URL modes separate component, full URL and form data encoding", async () => {
  const input = "Café & 🌎";
  assert.equal((await run("url-encode",input)).text,encodeURIComponent(input));
  assert.equal((await run("url-decode",encodeURIComponent(input))).text,input);
  assert.equal((await run("url-encode","a +~",{plus:true})).text,"a+%2B%7E");
  assert.equal((await run("url-encode","https://example.com/é?q=x y",{mode:"full",plus:true})).text,"https://example.com/%C3%A9?q=x%20y");
  assert.equal((await run("url-encode","a b\r\n💡",{lines:true})).text,"a%20b\r\n%F0%9F%92%A1");
  assert.equal((await run("url-encode","%20")).text,"%2520");
  assert.equal((await run("url-encode","")).text,"");
  assert.equal((await run("url-decode","")).text,"");
  assert.equal((await run("url-encode","a".repeat(URL_INPUT_LIMIT))).text.length,URL_INPUT_LIMIT);
  await assert.rejects(run("url-encode","a".repeat(URL_INPUT_LIMIT+1)),/exceeds/);
  await assert.rejects(run("url-encode","\uD800"),/incomplete Unicode/);
});

test("URL decoder preserves duplicate and empty query values and rejects malformed escapes", async () => {
  const result = await run("url-decode","https://example.test/?a=&a=%2B&empty&=x+y#anchor",{mode:"query",plus:true});
  assert.deepEqual(result.rows,[["a",""],["a","+"],["empty",""],["","x y"]]);
  assert.deepEqual(JSON.parse(result.text),result.rows);
  assert.equal((await run("url-decode","a+b%2Bc")).text,"a+b+c");
  assert.equal((await run("url-decode","%252B+%2525",{repeat:true,plus:true})).text,"+ %");
  await assert.rejects(run("url-decode","x%2z"),/character 2/);
  await assert.rejects(run("url-decode","%ff"),/UTF-8/);
  await assert.rejects(run("url-decode","a=1&q=%Z",{mode:"query"}),/Query parameter 2/);
  await assert.rejects(run("url-decode","%252525252520",{repeat:true}),/five/);
});

test("password output satisfies every enabled class at both length boundaries", () => {
  for (const length of [8,128]) {
    const {values,bits} = generatePasswords({...defaultPasswordOptions,length,count:10});
    assert.equal(values.length,10);
    assert.ok(bits > 0);
    for (const value of values) {
      assert.equal(value.length,length);
      assert.match(value,/[A-Z]/); assert.match(value,/[a-z]/); assert.match(value,/\d/);
      assert.match(value,/[^a-z0-9]/i); assert.doesNotMatch(value,/[0Ol1I|]/);
    }
  }
  const enabled = {uppercase:false,lowercase:false,numbers:true,symbols:false};
  const numeric = generatePasswords({...defaultPasswordOptions,enabled,length:8,excludeAmbiguous:false});
  assert.match(numeric.values[0],/^\d{8}$/);
  assert.equal(numeric.bits,Math.log2(10**8));
  assert.throws(() => generatePasswords({...defaultPasswordOptions,enabled:{...enabled,numbers:false}}),/Enable/);
  assert.throws(() => generatePasswords({...defaultPasswordOptions,length:129}),/8 to 128/);
});

test("passphrases use licensed list words and entropy reflects the eligible pool", () => {
  assert.equal(new Set(words).size,7776);
  const result = generatePassphrases(words,6,5,"-",true);
  assert.equal(result.values.length,5);
  for (const value of result.values) {
    assert.equal(value.split("-").length,6);
    assert.ok(value.split("-").every(word => /^[A-Z]/.test(word) && words.includes(word.toLowerCase())));
  }
  assert.equal(result.bits,6*Math.log2(words.filter(word => !word.includes("-")).length));
  assert.equal(generatePassphrases(words,3,1," ",false).bits,3*Math.log2(7776));
});
