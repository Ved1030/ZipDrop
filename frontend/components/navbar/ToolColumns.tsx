"use client";

import Link from "next/link";
import { ToolCategory, Tool, ToolGroup } from "@/data/toolCategories";
import { TOOL_REGISTRY } from "@/config/toolRegistry";
import { isVisibleInToolMenu, matchesToolPath, toolCategoryForPath } from "./navigation";

interface ToolColumnsProps {
  category: ToolCategory;
  pathname: string | null;
  onNavigate: () => void;
}

function ToolItem({ tool, active, onNavigate }: { tool: Tool; active: boolean; onNavigate: () => void }) {
  const iconColor = tool.iconColor || "var(--text-muted)";
  if (!tool.available) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "10px",
          padding: "8px 12px",
          borderRadius: "8px",
          color: "var(--text-muted)",
          fontSize: "13px",
          fontWeight: 400,
          cursor: "not-allowed",
          opacity: 0.5,
        }}
        aria-disabled="true"
      >
        {tool.icon && (
          <span style={{ display: "inline-flex", width: 16, height: 16, color: iconColor }}>
            <tool.icon size={14} strokeWidth={2} aria-hidden="true" />
          </span>
        )}
        <span style={{ flex: 1 }}>{tool.name}</span>
        {tool.comingSoon && (
          <span style={{ fontSize: "10px", fontWeight: 500, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
            Coming Soon
          </span>
        )}
      </div>
    );
  }

  return (
    <Link
      href={tool.href}
      className="mega-menu-tool-link"
      aria-current={active ? "page" : undefined}
      onClick={onNavigate}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "10px",
        padding: "8px 12px",
        borderRadius: "8px",
        textDecoration: "none",
        fontSize: "13px",
        fontWeight: 400,
      }}
    >
      {tool.icon && (
        <span style={{ display: "inline-flex", width: 16, height: 16, color: iconColor, transition: "color 0.15s ease" }}>
          <tool.icon size={14} strokeWidth={2} aria-hidden="true" />
        </span>
      )}
      <span style={{ flex: 1 }}>{tool.name}</span>
    </Link>
  );
}

function ToolColumn({ group, activeTool, onNavigate }: { group: ToolGroup; activeTool?: Tool; onNavigate: () => void }) {
  return (
    <div style={{ flex: 1, minWidth: "180px", maxWidth: "220px" }}>
      <div style={{ marginBottom: "12px", padding: "8px 12px", background: "var(--teal-light)", borderRadius: "8px" }}>
        <div style={{ margin: 0, fontSize: "12px", fontWeight: 600, color: "var(--primary-teal)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
          {group.title}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
        {group.tools.filter(isVisibleInToolMenu).map((tool) => (
          <ToolItem key={tool.id} tool={tool} active={tool === activeTool} onNavigate={onNavigate} />
        ))}
      </div>
    </div>
  );
}

export function ToolColumns({ category, pathname, onNavigate }: ToolColumnsProps) {
  let groups = category.groups;
  let activeTool = pathname ? groups.flatMap(({tools}) => tools)
    .find(({href, available}) => available && matchesToolPath(pathname, href)) : undefined;
  if (!activeTool && pathname && toolCategoryForPath(pathname) === category.id) {
    const registered = TOOL_REGISTRY.find(({href}) => matchesToolPath(pathname, href));
    if (registered) {
      activeTool = { ...registered, available: true };
      groups = [{ title: "Current tool", tools: [activeTool] }, ...groups];
    }
  }
  return (
    <div className="mega-menu-tool-columns">
      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px" }}>
        {groups.map((group) => (
          <ToolColumn key={group.title} group={group} activeTool={activeTool} onNavigate={onNavigate} />
        ))}
      </div>
    </div>
  );
}
