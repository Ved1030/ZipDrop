"use client";

import { ReactNode } from "react";
import RecommendedTools from "@/components/recommendations/RecommendedTools";
import AddToHomeScreenTip from "@/components/AddToHomeScreenTip";
import ToolInfoBlock from "@/components/tool/ToolInfoBlock";
import { ToolWorkspaceFrame, ToolSettingsSidebar, ToolWorkspaceInformation } from "./ToolWorkspaceFrame";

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
        <ToolWorkspaceFrame hasSettings={hasControls}>
        {header}

        <div className={`zd-tool-workspace zw-flow${result ? " zd-tool-workspace--with-result" : ""}${workspaceAfter ? " zd-tool-workspace--with-after" : ""}${hasControls ? " zd-tool-workspace--settings" : " zd-tool-workspace--single"}`}>
          {hasControls ? <>
            <section className="zd-tool-card zd-tool-upload-card zw-primary" aria-label="File workspace">
              {upload}
            </section>
            <aside className="zd-tool-card zd-tool-control-card zw-controls-wrap" aria-label="Tool controls">
              <ToolSettingsSidebar><div className="zd-tool-settings">{controls}</div></ToolSettingsSidebar>
              <div className="zd-tool-action">{action}</div>
            </aside>
          </> : (
            <section className="zd-tool-card zd-tool-upload-card zd-tool-upload-card--single zw-primary" aria-label="File workspace">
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
        </ToolWorkspaceFrame>

        <ToolWorkspaceInformation>
          <div className="zd-tool-info-panel">{defaultInstructions}</div>
          <div className="zd-tool-info-panel">{defaultPrivacy}</div>
        </ToolWorkspaceInformation>

        {toolId && <RecommendedTools toolId={toolId} />}
        <AddToHomeScreenTip />
      </div>
    </main>
  );
}
