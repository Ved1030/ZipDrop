"use client";

import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import UploadCard from "../UploadCard";
import ReceiveCard from "../ReceiveCard";

/**
 * Keeps the desktop receive panel tied to the sender panel's natural height.
 * Only the receiver is constrained, so measuring never feeds a stretched
 * receiver height back into the sender and grid row.
 */
export default function ShareReceivePanels() {
  const sectionRef = useRef<HTMLElement>(null);
  const [shareHeight, setShareHeight] = useState<number | null>(null);

  const measureShareCard = useCallback(() => {
    const shareCard = sectionRef.current?.querySelector<HTMLElement>(".share-upload-card");
    if (!shareCard) return;

    const styles = window.getComputedStyle(shareCard);
    const borderHeight = Number.parseFloat(styles.borderTopWidth || "0") + Number.parseFloat(styles.borderBottomWidth || "0");
    const contentHeight = shareCard.scrollHeight + borderHeight;
    // Read the sender's intrinsic content height, not its grid-rendered height.
    // This keeps the receiver synchronization one-way and avoids a stretched
    // row feeding back into the sender on the next observer pass.
    const nextHeight = Math.ceil(contentHeight);

    setShareHeight((previous) => (previous === nextHeight ? previous : nextHeight));
  }, []);

  useLayoutEffect(() => {
    const shareCard = sectionRef.current?.querySelector<HTMLElement>(".share-upload-card");
    if (!shareCard) return;

    let frame = 0;
    const scheduleMeasure = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(measureShareCard);
    };

    const resizeObserver = new ResizeObserver(scheduleMeasure);
    resizeObserver.observe(shareCard);

    // Upload/text state changes can alter intrinsic sender content while the
    // receiver remains constrained to the latest measured height.
    const mutationObserver = new MutationObserver(scheduleMeasure);
    mutationObserver.observe(shareCard, { childList: true, subtree: true, characterData: true });

    window.addEventListener("resize", scheduleMeasure);
    scheduleMeasure();

    return () => {
      window.cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener("resize", scheduleMeasure);
    };
  }, [measureShareCard]);

  const style = {
    width: "100%",
    maxWidth: "960px",
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "16px",
    alignItems: "stretch",
    justifyContent: "center",
    padding: "0 24px",
    animation: "fadeInUp 0.6s 0.1s cubic-bezier(0.22, 1, 0.36, 1) both",
    ...(shareHeight ? { "--share-card-height": `${shareHeight}px` } : {}),
  } as CSSProperties;

  return (
    <section
      id="share-receive"
      ref={sectionRef}
      className={`share-receive-layout${shareHeight ? " share-receive-layout--measured" : ""}`}
      style={style}
    >
      <UploadCard />
      <ReceiveCard />
    </section>
  );
}
