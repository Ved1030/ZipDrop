"use client";

import { ReactNode } from "react";
import RecommendedTools from "@/components/recommendations/RecommendedTools";
import AddToHomeScreenTip from "@/components/AddToHomeScreenTip";
import ToolInfoBlock from "@/components/tool/ToolInfoBlock";

interface UnifiedToolPageProps {
  header: ReactNode;
  upload: ReactNode;
  controls?: ReactNode;
  action: ReactNode;
  instructions?: ReactNode;
  privacy?: ReactNode;
  result?: ReactNode;
  workspaceAfter?: ReactNode;
  footer?: ReactNode;
  showFooterMessage?: boolean;
  toolId?: string;
  className?: string;
}

export default function UnifiedToolPage({
  header,
  upload,
  controls,
  action,
  instructions,
  privacy,
  result,
  workspaceAfter,
  toolId,
  className,
}: UnifiedToolPageProps) {
  const hasControls = Boolean(controls);
  const toolClass = toolId ? ` zd-tool-shell--${toolId}` : "";
  // Every tool keeps the same two compact information cards. Individual tools
  // can provide more specific copy, while these defaults cover legacy pages
  // that pre-date the shared card layout.
  const defaultInstructions = instructions ?? (
    <ToolInfoBlock
      title="How it works"
      items={[
        "Add a supported file in the upload area.",
        "Review the available settings for this tool.",
        "Choose the primary action to create and download your result.",
      ]}
      variant="notes"
    />
  );
  const defaultPrivacy = privacy ?? (
    <ToolInfoBlock
      title="Privacy & Security"
      items={[
        "Processing location varies by tool; check its file-handling notes.",
        "No account is required to use this tool.",
        "Reset the page when finished to clear the current selection.",
      ]}
      variant="privacy"
    />
  );
  return (
    <main className={`zd-tool-shell${toolClass}${className ? ` ${className}` : ""}`}>
      <div className="zd-tool-container">
        {header}

        <div className={`zd-tool-workspace${result ? " zd-tool-workspace--with-result" : ""}${workspaceAfter ? " zd-tool-workspace--with-after" : ""}${hasControls ? " zd-tool-workspace--settings" : " zd-tool-workspace--single"}`}>
          {hasControls ? <>
            <section className="zd-tool-card zd-tool-upload-card" aria-label="File workspace">
              {upload}
            </section>
            <aside className="zd-tool-card zd-tool-control-card" aria-label="Tool controls">
              <div className="zd-tool-settings">{controls}</div>
              <div className="zd-tool-action">{action}</div>
            </aside>
          </> : (
            <section className="zd-tool-card zd-tool-upload-card zd-tool-upload-card--single" aria-label="File workspace">
              {upload}
              <div className="zd-tool-action">{action}</div>
            </section>
          )}

          {workspaceAfter && <div className="zd-tool-workspace-after">{workspaceAfter}</div>}

          {result && (
            <div className="zd-tool-result-card">
              <div className="zd-tool-result-inner">{result}</div>
            </div>
          )}
        </div>

        <section className="zd-tool-info-row" aria-label="Tool information">
          <div className="zd-tool-info-panel">{defaultInstructions}</div>
          <div className="zd-tool-info-panel">{defaultPrivacy}</div>
        </section>

        {toolId && <RecommendedTools toolId={toolId} />}
        <AddToHomeScreenTip />
      </div>
    </main>
  );
}
