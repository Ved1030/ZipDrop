import { processText } from "../lib/text/process";
import type { Input, Options, ToolId } from "../lib/text/types";

self.onmessage = (event: MessageEvent<{ tool: ToolId; input: Input; options: Options }>) => {
  try {
    const { tool, input, options } = event.data;
    self.postMessage({ result: processText(tool, input, options) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "Text processing failed." });
  }
};
