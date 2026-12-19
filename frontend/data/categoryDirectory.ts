import { getCategoryById, type ToolCategory } from "@/data/toolCategories";
import { getRegisteredTool } from "@/config/toolRegistry";
import { CATEGORY_CONTENT, CATEGORY_TOOL_DESCRIPTIONS } from "./categoryContent";

/** Category-only projection: shared navigation and individual tools retain their registry copy. */
export function getCategoryDirectory(id: string): ToolCategory | undefined {
  const original = getCategoryById(id);
  if (!original || !CATEGORY_CONTENT[id]) return original;
  const groups = original.groups.map(group => ({
    ...group,
    tools: group.tools.filter(tool => tool.available && !tool.comingSoon).map(tool => {
      const href = tool.id === "edit-pdf" ? "/editor?type=pdf"
        : tool.id === "word-editor" ? "/editor?type=word" : tool.href;
      return { ...tool, href, name: tool.id === "edit-pdf" ? "PDF Editor" : tool.name,
        description: CATEGORY_TOOL_DESCRIPTIONS[href] ?? tool.description };
    }),
  })).filter(group => group.tools.length > 0);
  if (id === "compression-tools" || id === "image-tools") {
    const target = getRegisteredTool("compress-image");
    const group = groups.find(group => group.title === "Image Compression" || group.title === "Image Optimization");
    if (target && group && !groups.some(group => group.tools.some(tool => tool.href === target.href))) {
      group.tools.push({ ...target, available: true, description: CATEGORY_TOOL_DESCRIPTIONS[target.href] });
    }
  }
  return { ...original, description: CATEGORY_CONTENT[id].description, groups };
}

export function getCategoryTools(id: string) {
  const tools = getCategoryDirectory(id)?.groups.flatMap(group => group.tools)
    .filter(tool => tool.available && !tool.comingSoon) ?? [];
  return [...new Map(tools.map(tool => [tool.href, tool])).values()];
}
