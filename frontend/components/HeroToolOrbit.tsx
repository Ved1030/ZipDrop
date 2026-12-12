"use client";

import { useState, type CSSProperties } from "react";
import { CloudUpload } from "lucide-react";
import { TOOL_CATEGORIES } from "@/data/toolCategories";
import { getAvailableTools, type RegisteredTool } from "@/config/toolRegistry";

type OrbitItem = Pick<RegisteredTool, "id" | "name" | "href" | "icon" | "iconColor">;
const registeredTools: OrbitItem[] = getAvailableTools().map((tool) => ({
  id: tool.id, name: tool.name, href: tool.href, icon: tool.icon, iconColor: tool.iconColor,
}));
const configuredTools: OrbitItem[] = TOOL_CATEGORIES.flatMap((category) => category.groups.flatMap((group) => group.tools))
  .filter((tool) => tool.available && !tool.comingSoon && tool.id !== "share-file" && tool.icon)
  .map((tool) => ({ id: tool.id, name: tool.name, href: tool.href, icon: tool.icon!, iconColor: tool.iconColor || "var(--primary-teal)" }));
// Keep distinct configured tools even when two aliases intentionally share a
// route (for example, Word Editor and Edit DOCX). Deduplicate by tool identity,
// not URL, so the orbit represents the complete available tool catalog.
const seenIds = new Set(registeredTools.map((tool) => tool.id));
const completeToolList = [
  ...registeredTools,
  ...configuredTools.filter((tool) => {
    if (seenIds.has(tool.id)) return false;
    seenIds.add(tool.id);
    return true;
  }),
];
const orbitItems = [
  { id: "file-sharing", name: "File Sharing", icon: CloudUpload, color: "var(--primary-teal)" },
  ...completeToolList.filter((tool) => tool.id !== "share-file").map((tool) => ({ id: tool.id, name: tool.name, icon: tool.icon, color: tool.iconColor })),
];

function stableHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

// A deterministic first pass keeps server and client markup identical while
// still avoiding the registry's category-by-category visual order.
const initialToolOrder = orbitItems
  .map((item, index) => ({ index, sortKey: stableHash(item.id) }))
  .sort((a, b) => a.sortKey - b.sortKey)
  .map(({ index }) => index);

let randomToolQueue: number[] = [];
let randomToolCursor = 0;

function nextRandomToolIndex(currentIndex: number) {
  if (randomToolCursor >= randomToolQueue.length) {
    randomToolQueue = orbitItems.map((_, index) => index);
    for (let index = randomToolQueue.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [randomToolQueue[index], randomToolQueue[swapIndex]] = [randomToolQueue[swapIndex], randomToolQueue[index]];
    }
    randomToolCursor = 0;
  }

  let nextIndex = randomToolQueue[randomToolCursor++];
  if (nextIndex === currentIndex && randomToolCursor < randomToolQueue.length) {
    [nextIndex, randomToolQueue[randomToolCursor]] = [randomToolQueue[randomToolCursor], nextIndex];
  }
  return nextIndex;
}

// Sixteen fixed slots reduce the interval between cards by 25% while keeping
// enough arc-length clearance for the existing tile dimensions and ellipse.
const orbitDurationSeconds = Math.max(60, orbitItems.length * 1.6);
const ORBIT_SLOT_COUNT = 16;
const orbitSlotStepSeconds = orbitDurationSeconds / ORBIT_SLOT_COUNT;

function OrbitSlot({ slotIndex }: { slotIndex: number }) {
  const [itemIndex, setItemIndex] = useState(initialToolOrder[slotIndex % initialToolOrder.length]);
  const item = orbitItems[itemIndex];
  const Icon = item.icon;
  const style = {
    animationDelay: `${-(slotIndex * orbitSlotStepSeconds)}s`,
    animationDuration: `${orbitDurationSeconds}s`,
  } as CSSProperties;

  return (
    <span
      className="hero-tool-orbit-item"
      style={style}
      onAnimationIteration={() => setItemIndex((current) => nextRandomToolIndex(current))}
    >
      <span className="hero-tool-orbit-tile">
        <Icon className="hero-tool-orbit-icon" size={28} strokeWidth={2} style={{ color: item.color }} />
        <span className="hero-tool-orbit-label">{item.name}</span>
      </span>
    </span>
  );
}

/** Decorative, non-interactive category orbit for the homepage hero. */
export default function HeroToolOrbit() {
  return (
    <div className="hero-tool-orbit" aria-hidden="true">
      <div className="hero-tool-orbit-track">
        {Array.from({ length: ORBIT_SLOT_COUNT }, (_, slotIndex) => <OrbitSlot key={slotIndex} slotIndex={slotIndex} />)}
      </div>
      <span className="hero-tool-orbit-dot hero-tool-orbit-dot-one" />
      <span className="hero-tool-orbit-dot hero-tool-orbit-dot-two" />
      <span className="hero-tool-orbit-dot hero-tool-orbit-dot-three" />
      <span className="hero-tool-orbit-dot hero-tool-orbit-dot-four" />
      <span className="hero-tool-orbit-dot hero-tool-orbit-dot-five" />
      <span className="hero-tool-orbit-dot hero-tool-orbit-dot-six" />
    </div>
  );
}
