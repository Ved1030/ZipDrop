import { findReplace } from "./findReplace";
import { compareTexts } from "./compare";
import { analyze, normalize } from "./analyze";
import { limits, OUTPUT_LIMIT, utf8Bytes, validateText } from "./limits";
import { transform } from "./transform";
import { textTools } from "../../config/textTools";
import type { Input, Options, ToolId } from "./types";

export function processText(id: ToolId, input: Input, options: Options) {
  const tool = textTools.find((tool) => tool.id === id);
  if (!tool) throw new Error("Unknown text tool.");
  validateText(input.text, id === "find-replace" && options.regex ? limits.regex : tool.limit);
  if (id === "text-compare") validateText(input.modified ?? "", tool.limit);
  const result = id.endsWith("-counter") ? analyze(id,input.text,options)
    : id === "text-compare" ? compareTexts(input.text,input.modified ?? "",options)
    : id === "find-replace" ? findReplace(input, options) : transform(id,input.text,options);
  if (!["text-compare","find-replace"].includes(id)) {
    result.output = normalize(result.output);
    if (options.eol === "CRLF") result.output = result.output.replace(/\n/g,"\r\n");
  }
  if (result.output.length > OUTPUT_LIMIT || utf8Bytes(result.output) > OUTPUT_LIMIT)
    throw new Error("The result exceeds the 20 MB output limit. Reduce input or output expansion.");
  return result;
}
