import {
  ArrowRight,
  HelpCircle,
  Home,
  Info,
  Layers,
  PenTool,
  Share2,
  type LucideIcon,
} from "lucide-react";
import { TOOL_REGISTRY, type ToolCategoryId } from "@/config/toolRegistry";
import { TOOL_CATEGORIES } from "@/data/toolCategories";

export interface NavItem {
  id: string;
  href: string;
  label: string;
  icon: LucideIcon;
  sectionId: string | null;
}

const HOME_ITEM: NavItem = { id: "home", href: "/", label: "Home", icon: Home, sectionId: "home" };
const TOOLS_ITEM: NavItem = { id: "tools", href: "/conversion", label: "Tools", icon: Layers, sectionId: null };
const SHARE_ITEM: NavItem = { id: "share", href: "/#share-receive", label: "Share", icon: Share2, sectionId: "share-receive" };
const EDITOR_ITEM: NavItem = { id: "editor", href: "/editor", label: "Editor", icon: PenTool, sectionId: null };
const ABOUT_ITEM: NavItem = { id: "about", href: "/about", label: "About", icon: Info, sectionId: null };

export const TOOLS_NAV_ITEM = TOOLS_ITEM;
export const MAIN_NAV_ITEMS: NavItem[] = [HOME_ITEM, SHARE_ITEM, EDITOR_ITEM, ABOUT_ITEM];
export const PRIMARY_NAV_ITEMS: NavItem[] = [HOME_ITEM, TOOLS_ITEM, SHARE_ITEM, EDITOR_ITEM, ABOUT_ITEM];

export const HELP_NAV_ITEM: NavItem = {
  id: "help",
  href: "/help",
  label: "Help",
  icon: HelpCircle,
  sectionId: null,
};

export const GET_STARTED_NAV_ITEM: NavItem = {
  id: "get-started",
  href: "/#share-receive",
  label: "Get Started",
  icon: ArrowRight,
  sectionId: "share-receive",
};

const TOOL_CATEGORY_ROUTES = [
  ["/conversion", "conversion-tools"],
  ["/text-tools", "text-tools"],
  ["/utility-tools", "utility-tools"],
  ["/pdf-tools", "pdf-tools"],
  ["/document-tools", "document-tools"],
  ["/compression", "compression-tools"],
  ["/image-tools", "image-tools"],
  ["/pdf", "pdf-tools"],
  ["/editor", "online-editor"],
];
const CATEGORY_IDS: Record<ToolCategoryId, string> = {
  pdf: "pdf-tools", office: "conversion-tools", image: "image-tools",
  document: "document-tools", compression: "compression-tools", editing: "online-editor",
  text: "text-tools", utility: "utility-tools", sharing: "utility-tools",
};

export function matchesToolPath(pathname: string, href: string) {
  const path = href.split(/[?#]/, 1)[0];
  return !href.includes("#") && Boolean(path) && (pathname === path || pathname.startsWith(`${path}/`));
}

export function isVisibleInToolMenu(tool: { id: string }) {
  return tool.id !== "add-text-to-image";
}

export function toolCategoryForPath(pathname: string | null): string | undefined {
  if (!pathname) return;
  const section = TOOL_CATEGORY_ROUTES.find(([href]) => matchesToolPath(pathname, href));
  if (section) return section[1];
  const tool = TOOL_REGISTRY.find(({href}) => matchesToolPath(pathname, href));
  if (tool) return CATEGORY_IDS[tool.category];
  const category = TOOL_CATEGORIES.find(({groups}) => groups.some(({tools}) =>
    tools.some(({href}) => matchesToolPath(pathname, href))));
  return category?.id ?? (matchesToolPath(pathname, "/conversion") ? "conversion-tools" : undefined);
}

export function isNavItemActive(pathname: string | null, hash: string, item: NavItem): boolean {
  if (!pathname) return false;

  if (item.id === "home") return pathname === "/" && hash !== "#share-receive";
  if (item.id === "share") return pathname === "/" && hash === "#share-receive";
  if (item.id === "tools") {
    return Boolean(toolCategoryForPath(pathname));
  }

  const path = item.href.split("#")[0];
  return pathname === path || pathname.startsWith(`${path}/`);
}
