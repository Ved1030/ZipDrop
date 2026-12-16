"use client";

import { ReactNode } from "react";
import { Lock } from "lucide-react";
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
  footer,
  showFooterMessage = true,
  toolId,
  className,
}: UnifiedToolPageProps) {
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
        "Your selected input is used only to produce the requested result.",
        "No account is required to use this tool.",
        "Reset the page when finished to clear the current selection.",
      ]}
      variant="privacy"
    />
  );

  return (
    <main className={`zd-tool-shell${className ? ` ${className}` : ""}`}>
      <div className="zd-tool-container">
        {header}

        <div className={`zd-tool-workspace${result ? " zd-tool-workspace--with-result" : ""}`}>
          <section className="zd-tool-card zd-tool-upload-card" aria-label="File workspace">
            {upload}
          </section>

          <aside className="zd-tool-card zd-tool-control-card" aria-label="Tool controls">
            {controls && <div className="zd-tool-settings">{controls}</div>}
            <div className="zd-tool-action">{action}</div>
            <div className="zd-tool-instructions">{defaultInstructions}</div>
            <div className="zd-tool-privacy">{defaultPrivacy}</div>
          </aside>

          {result && (
            <div className="zd-tool-result-card">
              <div className="zd-tool-result-inner">{result}</div>
            </div>
          )}
        </div>

        {showFooterMessage && (
          <div className="zd-tool-footer-message">
            <Lock size={13} aria-hidden="true" />
            Files are processed securely and deleted after conversion. No permanent storage.
          </div>
        )}
        {footer}
        {toolId && <RecommendedTools toolId={toolId} />}
        <AddToHomeScreenTip />
      </div>
    </main>
  );
}
