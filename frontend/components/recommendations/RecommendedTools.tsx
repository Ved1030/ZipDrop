import RecommendedToolCard from "@/components/recommendations/RecommendedToolCard";
import { RECOMMENDATION_COUNT, getRecommendedTools } from "@/utils/toolRecommendations";
import { getRegisteredTool, type RegisteredTool } from "@/config/toolRegistry";

export interface RecommendedToolsProps {
  toolId: string;
  limit?: number;
  /** Optional curated order for pages whose workflow has a specific next step. */
  toolIds?: readonly string[];
}

export default function RecommendedTools({
  toolId,
  limit = RECOMMENDATION_COUNT,
  toolIds,
}: RecommendedToolsProps) {
  const curatedTools = toolIds ? (() => {
    const selected: RegisteredTool[] = [];
    const seenHrefs = new Set<string>();
    for (const id of toolIds) {
      const tool = getRegisteredTool(id);
      if (!tool || tool.id === toolId || seenHrefs.has(tool.href)) continue;
      selected.push(tool);
      seenHrefs.add(tool.href);
      if (selected.length >= limit) break;
    }
    return selected;
  })() : undefined;
  const tools = curatedTools?.length === limit ? curatedTools : getRecommendedTools(toolId, limit);
  if (tools.length === 0) return null;

  return (
    <section className="zd-recommendations" aria-labelledby="recommended-tools-heading">
      <div className="zd-rec-heading">
        <h2 id="recommended-tools-heading">Recommended Tools</h2>
        <p>Continue working with your files using these related tools.</p>
      </div>
      <div className="zd-rec-grid">
        {tools.map((tool) => (
          <RecommendedToolCard key={tool.id} tool={tool} />
        ))}
      </div>
    </section>
  );
}
