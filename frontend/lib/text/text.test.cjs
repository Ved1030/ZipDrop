/* eslint-disable @typescript-eslint/no-require-imports -- This test harness loads code through a CommonJS TypeScript hook. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { test } = require("node:test");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  module._compile(ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText, filename);
};
const { processText } = require("./process.ts");
const { defaults } = require("./types.ts");
const { utf8Bytes, validateText, limits } = require("./limits.ts");
const { textTools } = require("../../config/textTools.ts");
const run = (id, text, settings = {}, input = {}) => processText(id, { text, ...input }, { ...defaults, ...settings });

test("all tools accept empty and whitespace-only text", () => {
  for (const {id} of textTools) {
    assert.equal(typeof run(id,"").output,"string");
    assert.equal(typeof run(id," \r\n  ").output,"string");
  }
});
test("counters distinguish Unicode units and segment multilingual text", () => {
  assert.equal(run("character-counter","👩‍💻e\u0301").stats["Visible characters"],2);
  assert.equal(utf8Bytes("é你🙂"),9);
  assert.equal(run("character-counter","x\r\ny").stats["Line breaks"],1);
  assert.equal(run("word-counter","hello-world 42", {numbers:false}).stats.Words,1);
  assert.equal(run("word-counter","你好世界").stats.Words,2);
  assert.equal(run("sentence-counter","Dr. Lee arrived. Next.",{abbreviations:true}).stats.Sentences,2);
});
test("Unicode casing and text formatting are plain-text operations", () => {
  assert.equal(run("case-converter","istanbul",{casing:"upper",locale:"tr"}).output,"İSTANBUL");
  assert.equal(run("case-converter","hello-world",{casing:"pascal"}).output,"HelloWorld");
  assert.equal(run("text-formatter","<b>“A”</b>👩‍💻\r\nB",{strip:true,smart:true,emoji:true}).output,'"A", B');
  assert.equal(run("text-formatter","a\nb",{operation:"number",start:9,eol:"CRLF"}).output,"9. a\r\n10. b");
  assert.equal(run("remove-extra-spaces","   A  !\r\n\r\nB\u00a0 C",{indent:true}).output,"   A!\n\nB C");
});
test("dedupe preserves original content and sorts numeric runs", () => {
  assert.equal(run("remove-duplicate-lines"," A \na\nB",{occurrence:"last",trim:true}).output,"a\nB");
  assert.equal(run("remove-duplicate-lines","A\na\nB",{duplicates:"unique"}).output,"B");
  assert.equal(run("text-sorter","item10\nitem2").output,"item2\nitem10");
  assert.equal(run("text-sorter","10|2|a",{items:"custom",delimiter:"|",order:"numeric"}).output,"2|10|a");
});
test("formatter splits independently of the selected join separator", () => {
  const format = (input, options) => run("text-formatter", input, options).output;
  assert.equal(format("j h i", {splitBy:"words",joinSeparator:"comma-space"}), "j, h, i");
  assert.equal(format("Red Apple\r\nBanana\nOrange", {joinSeparator:"comma-space"}), "Red Apple, Banana, Orange");
  assert.equal(format("a, b, c", {splitBy:"commas",joinSeparator:"newline"}), "a\nb\nc");
  assert.equal(format("a\tb\tc", {splitBy:"tabs",joinSeparator:"semicolon"}), "a;b;c");
  assert.equal(format("a;b;c", {splitBy:"semicolons",joinSeparator:"hyphen"}), "a-b-c");
  assert.equal(format("a,b,c", {splitBy:"commas",joinSeparator:"same"}), "a,b,c");
  assert.equal(format("a||b||c", {splitBy:"custom",delimiter:"||",joinSeparator:"space"}), "a b c");
  assert.equal(format("a\nb", {joinSeparator:"comma",separator:"!"}), "a,b");
  assert.equal(format("a\nb", {joinSeparator:"custom",separator:"\\t"}), "a\tb");
  assert.equal(format("", {splitBy:"tabs",prefix:"["}), "");
  assert.throws(() => format("a b", {splitBy:"custom",delimiter:""}), /custom delimiter/);
});
test("sorter splits and joins independently of sort order", () => {
  const examples = [
    ["hi can", {items:"words",order:"asc",sortSeparator:"hyphen"}, "can-hi", 2],
    ["banana apple mango", {items:"words",order:"asc",sortSeparator:"comma-space"}, "apple, banana, mango", 3],
    ["10,2,1", {items:"commas",order:"natural",sortSeparator:"hyphen"}, "1-2-10", 3],
    ["zebra-apple-banana", {items:"custom",delimiter:"-",order:"asc",sortSeparator:"space"}, "apple banana zebra", 3],
  ];
  for (const [input, options, output, count] of examples) {
    assert.deepEqual(run("text-sorter",input,options), {output,stats:{"Items in":count,"Items out":count}});
  }
});
test("sorter keeps input delimiters literal and counts filtered items", () => {
  const sort = (input, options) => run("text-sorter",input,options);
  assert.deepEqual(sort("b.*a.*B.*", {items:"custom",delimiter:".*",dedupe:true,sortSeparator:"custom",separator:" / "}),
    {output:"a / b",stats:{"Items in":4,"Items out":2}});
  assert.equal(sort("b\\na", {items:"custom",delimiter:"\\n",sortSeparator:"tab"}).output, "a\tb");
  assert.equal(sort("b\ta", {items:"tabs"}).output, "a\tb");
  assert.equal(sort("b;a", {items:"semicolons",sortSeparator:"comma"}).output, "a,b");
  assert.equal(sort("b;a", {items:"semicolons"}).output, "a;b");
  assert.equal(sort("b,a", {items:"commas",sortSeparator:"newline"}).output, "a\nb");
  assert.throws(() => sort("a b", {items:"custom",delimiter:""}), /Enter a custom delimiter/);
});
test("case converter keeps all twelve modes available", () => {
  const expected = {
    upper:"HELLO WORLD", lower:"hello world", sentence:"Hello world", title:"Hello World",
    capitalize:"Hello World", camel:"helloWorld", pascal:"HelloWorld", snake:"hello_world",
    kebab:"hello-world", constant:"HELLO_WORLD", alternating:"HeLlO wOrLd", inverse:"hELLO wORLD",
  };
  for (const [casing,output] of Object.entries(expected)) {
    assert.equal(run("case-converter","Hello World",{casing}).output,output,casing);
  }
});
test("literal replacement preserves dollar signs and regex supports captures and rules", () => {
  assert.equal(run("find-replace","x.$ x.$",{search:".$",replacement:"$&$1"},{action:"all"}).output,"x$&$1 x$&$1");
  assert.equal(run("find-replace","a2 b3",{search:"(\\p{L})(\\d)",replacement:"$2$1",regex:true},{action:"all"}).output,"2a 3b");
  assert.equal(run("find-replace","cat cats cat",{search:"cat",replacement:"dog",whole:true},{action:"next",index:1}).output,"cat cats dog");
  assert.equal(run("find-replace","a",{search:"a",replacement:"b",rules:"b\tc\nc\td"},{action:"all"}).output,"d");
  assert.throws(()=>run("find-replace","text",{search:"(",regex:true}),/Invalid regular expression/);
});
test("comparison handles EOL, case, empty input and exact patch context", () => {
  assert.equal(run("text-compare","A\r\nB",{sensitive:true},{modified:"a\nb"}).stats["Line similarity"],"100%");
  const difference = run("text-compare","a\nb\nc\nd\n",{context:0},{modified:"a\nx\nc\ny\n"});
  assert.equal(difference.stats.Changed,2);
  assert.match(difference.output,/@@ -2,1 \+2,1 @@\n-b\n\+x/);
  assert.match(run("text-compare","",{},{modified:"hello"}).output,/@@ -0,0 \+1,1 @@\n\+hello/);
});
test("hard limits and excessive output are rejected explicitly", () => {
  assert.throws(()=>validateText("你".repeat(400_000),limits.compare),/UTF-8/);
  assert.throws(()=>validateText("\n".repeat(20_000),limits.compare),/line limit/);
  assert.throws(()=>run("text-formatter","x\n".repeat(20_000),{prefix:"a".repeat(1500)}),/safety limit/);
  assert.equal(run("remove-extra-spaces","a".repeat(200_000)).output.length,200_000);
});
