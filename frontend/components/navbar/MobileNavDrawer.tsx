"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, ChevronRight, X, type LucideIcon } from "lucide-react";
import ZipDropLogo from "@/components/brand/ZipDropLogo";
import { TOOL_CATEGORIES, type Tool } from "@/data/toolCategories";
import { TOOL_REGISTRY, type RegisteredTool, type ToolCategoryId } from "@/config/toolRegistry";
import {
  GET_STARTED_NAV_ITEM,
  HELP_NAV_ITEM,
  MAIN_NAV_ITEMS,
  TOOLS_NAV_ITEM,
  isNavItemActive,
  isVisibleInToolMenu,
  toolCategoryForPath,
  type NavItem,
} from "./navigation";

interface MobileNavDrawerProps {
  open: boolean;
  onClose: () => void;
}

interface MobileTool {
  id: string;
  name: string;
  href: string;
  icon: LucideIcon;
  iconColor: string;
  available: boolean;
  comingSoon?: boolean;
}

interface MobileToolGroup {
  id: string;
  title: string;
  tools: MobileTool[];
}

interface MobileToolCategory {
  id: string;
  name: string;
  icon: LucideIcon;
  iconColor: string;
  iconBg: string;
  groups: MobileToolGroup[];
}

const REGISTRY_CATEGORY_LABELS: Record<ToolCategoryId, string> = {
  pdf: "PDF Tools",
  office: "Conversion Tools",
  image: "Image Tools",
  document: "Document Tools",
  compression: "Compression Tools",
  editing: "Document Editors",
  text: "Text Tools",
  utility: "Utility Tools",
  sharing: "Other Tools",
};

const REGISTRY_CATEGORY_IDS: Record<ToolCategoryId, string> = {
  pdf: "pdf-tools",
  office: "conversion-tools",
  image: "image-tools",
  document: "document-tools",
  compression: "compression-tools",
  editing: "online-editor",
  text: "text-tools",
  utility: "utility-tools",
  sharing: "registry-sharing",
};

const IMAGE_INPUT_FORMATS = new Set(["jpg", "png", "webp", "svg", "image"]);

function isToolActive(pathname: string | null, href: string) {
  if (!pathname || href.includes("#")) return false;
  const path = href.split("#")[0];
  if (path === "/") return pathname === "/";
  return pathname === path || pathname.startsWith(`${path}/`);
}

function toDomId(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]/g, "-");
}

function toMobileTool(tool: Tool, fallbackIcon: LucideIcon, fallbackColor: string): MobileTool {
  return {
    id: tool.id,
    name: tool.name,
    href: tool.href,
    icon: (tool.icon ?? fallbackIcon) as LucideIcon,
    iconColor: tool.iconColor ?? fallbackColor,
    available: tool.available,
    comingSoon: tool.comingSoon,
  };
}

function registryGroupTitle(tool: RegisteredTool, categoryId: string) {
  if (categoryId === "compression-tools") {
    return tool.inputFormats.some((format) => IMAGE_INPUT_FORMATS.has(format))
      ? "Image Compression"
      : "PDF Compression";
  }
  return "All Tools";
}

function buildMobileCategories(): MobileToolCategory[] {
  const categories: MobileToolCategory[] = TOOL_CATEGORIES.map((category) => ({
    id: category.id,
    name: category.name,
    icon: category.icon as LucideIcon,
    iconColor: category.iconColor,
    iconBg: category.iconBg,
    groups: category.groups.map((group) => ({
      id: `${category.id}:${group.title}`,
      title: group.title,
      tools: group.tools.map((tool) =>
        toMobileTool(tool, category.icon as LucideIcon, category.iconColor),
      ),
    })),
  }));

  const seenIds = new Set(
    categories.flatMap((category) => category.groups.flatMap((group) => group.tools.map((tool) => tool.id))),
  );
  const seenHrefs = new Set(
    categories.flatMap((category) => category.groups.flatMap((group) => group.tools.map((tool) => tool.href))),
  );

  for (const tool of TOOL_REGISTRY) {
    if (seenIds.has(tool.id) || seenHrefs.has(tool.href)) continue;

    const categoryId = REGISTRY_CATEGORY_IDS[tool.category];
    let category = categories.find((item) => item.id === categoryId);
    if (!category) {
      category = {
        id: categoryId,
        name: REGISTRY_CATEGORY_LABELS[tool.category],
        icon: tool.icon,
        iconColor: tool.iconColor,
        iconBg: "var(--teal-light)",
        groups: [],
      };
      categories.push(category);
    }

    const title = registryGroupTitle(tool, category.id);
    let group = category.groups.find((item) => item.title === title);
    if (!group) {
      group = { id: `${category.id}:${title}`, title, tools: [] };
      category.groups.push(group);
    }

    group.tools.push({
      id: tool.id,
      name: tool.name,
      href: tool.href,
      icon: tool.icon,
      iconColor: tool.iconColor,
      available: true,
    });
    seenIds.add(tool.id);
    seenHrefs.add(tool.href);
  }

  return categories.map((category) => ({
    ...category,
    groups: category.groups.map((group) => ({
      ...group,
      tools: group.tools.filter(isVisibleInToolMenu),
    })),
  })).filter((category) => category.groups.length > 0);
}

export default function MobileNavDrawer({ open, onClose }: MobileNavDrawerProps) {
  const pathname = usePathname();
  const router = useRouter();
  const drawerRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const closeActionRef = useRef(onClose);
  const openRef = useRef(open);
  const afterCloseRef = useRef<(() => void) | null>(null);
  const [present, setPresent] = useState(open);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    closeActionRef.current = onClose;
    openRef.current = open;
  }, [onClose, open]);
  const closeDrawer = useCallback(() => closeActionRef.current(), []);
  const finishClosing = useCallback(() => {
    if (!openRef.current) setPresent(false);
  }, []);

  useEffect(() => {
    if (open) {
      afterCloseRef.current = null;
      if (!present) {
        setPresent(true);
        return;
      }
      // Paint the offscreen position before transitioning a newly mounted drawer.
      let secondFrame = 0;
      const firstFrame = requestAnimationFrame(() => {
        secondFrame = requestAnimationFrame(() => setVisible(true));
      });
      return () => {
        cancelAnimationFrame(firstFrame);
        cancelAnimationFrame(secondFrame);
      };
    }
    setVisible(false);
    if (!present) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finishClosing();
      return;
    }
    // transitionend normally completes closing; the timer covers cancelled
    // transitions (for example, a viewport change while the drawer is closing).
    const timer = window.setTimeout(finishClosing, 350);
    return () => window.clearTimeout(timer);
  }, [open, present, finishClosing]);

  useEffect(() => {
    if (present) return;
    const action = afterCloseRef.current;
    afterCloseRef.current = null;
    action?.();
  }, [present]);
  const previousPathnameRef = useRef(pathname);
  const routeCategory = toolCategoryForPath(pathname);
  const [hash, setHash] = useState("");
  const [toolsOpen, setToolsOpen] = useState(() => isNavItemActive(pathname, "", TOOLS_NAV_ITEM));
  const [openCategories, setOpenCategories] = useState<string[]>(() => routeCategory ? [routeCategory] : []);
  const [openGroups, setOpenGroups] = useState<string[]>([]);

  const categories = useMemo(() => buildMobileCategories(), []);
  const toolsActive = isNavItemActive(pathname, hash, TOOLS_NAV_ITEM);

  useEffect(() => {
    const updateHash = () => setHash(window.location.hash);
    updateHash();
    window.addEventListener("hashchange", updateHash);
    return () => window.removeEventListener("hashchange", updateHash);
  }, []);

  useEffect(() => {
    if (previousPathnameRef.current === pathname) return;
    previousPathnameRef.current = pathname;
    setToolsOpen(Boolean(routeCategory));
    setOpenCategories(routeCategory ? [routeCategory] : []);
    setOpenGroups([]);
    closeDrawer();
  }, [pathname, closeDrawer, routeCategory]);

  useEffect(() => {
    if (!present) return;

    const trigger = document.activeElement as HTMLElement | null;
    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => closeRef.current?.focus({ preventScroll: true }), 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDrawer();
        return;
      }
      if (event.key !== "Tab" || !drawerRef.current) return;

      const focusable = Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>(
          'a[href]:not([tabindex="-1"]), button:not([disabled]):not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    const desktopQuery = window.matchMedia("(min-width: 901px)");
    const handleViewportChange = (event: MediaQueryListEvent) => {
      if (event.matches) closeDrawer();
    };

    document.addEventListener("keydown", handleKeyDown);
    desktopQuery.addEventListener?.("change", handleViewportChange);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
      desktopQuery.removeEventListener?.("change", handleViewportChange);
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [present, closeDrawer]);

  const handleLinkCapture = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
    if (!anchor || anchor.hasAttribute("download") || (anchor.target && anchor.target !== "_self")) return;
    const url = new URL(anchor.href, window.location.href);
    if (url.origin !== window.location.origin) return;
    // Finish the exit before Next.js replaces this page's navbar and portal.
    event.preventDefault();
    afterCloseRef.current = () => router.push(url.pathname + url.search + url.hash);
    closeDrawer();
  }, [router, closeDrawer]);

  const handleNavClick = useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>, item: NavItem) => {
      closeDrawer();
      if (!item.sectionId || pathname !== "/") return;
      const element = document.getElementById(item.sectionId);
      if (element) {
        event.preventDefault();
        const nextHash = item.href.includes("#") ? `#${item.href.split("#")[1]}` : "";
        afterCloseRef.current = () => {
          element.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
          if (window.location.hash !== nextHash) {
            window.history.replaceState(null, "", `${window.location.pathname}${nextHash}`);
          }
          setHash(nextHash);
        };
      }
    },
    [closeDrawer, pathname],
  );

  const toggleCategory = useCallback((id: string) => {
    setOpenCategories((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }, []);

  const toggleGroup = useCallback((id: string) => {
    setOpenGroups((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }, []);

  const ToolsIcon = TOOLS_NAV_ITEM.icon;
  const HelpIcon = HELP_NAV_ITEM.icon;
  const StartIcon = GET_STARTED_NAV_ITEM.icon;

  // Opening/closing only changes the shell. Keep the large tool tree stable so
  // those updates do not compete with the compositor's slide transition.
  const drawerContent = useMemo(() => (
      <div
        ref={drawerRef}
        id="zd-mobile-nav-drawer"
        className="zd-mobile-nav-drawer"
        onTransitionEnd={(event) => {
          if (event.target === event.currentTarget && event.propertyName === "transform") finishClosing();
        }}
        role="dialog"
        aria-modal="true"
        aria-label="Site navigation menu"
      >
        <div className="zd-mobile-nav-header">
          <Link
            href="/"
            className="zd-mobile-nav-logo"
            onClick={(event) => handleNavClick(event, MAIN_NAV_ITEMS[0])}
            aria-label="ZipDrop home"
          >
            <ZipDropLogo size="small" />
          </Link>
          <button
            ref={closeRef}
            type="button"
            className="zd-mobile-nav-close"
            onClick={closeDrawer}
            aria-label="Close menu"
          >
            <X size={20} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>

        <div className="zd-mobile-nav-scroll">
          <nav aria-label="Mobile main navigation" className="zd-mobile-nav-links">
            <NavLink
              link={MAIN_NAV_ITEMS[0]}
              active={isNavItemActive(pathname, hash, MAIN_NAV_ITEMS[0])}
              onClick={handleNavClick}
            />

            <div className="zd-mobile-nav-tools">
              <button
                type="button"
                className={`zd-mobile-nav-link${toolsActive ? " active" : ""}`}
                onClick={() => setToolsOpen((value) => !value)}
                aria-expanded={toolsOpen}
                aria-controls="zd-mobile-tools-panel"
              >
                <ToolsIcon size={19} aria-hidden="true" />
                <span>Tools</span>
                <ChevronDown
                  size={18}
                  className={`zd-mobile-nav-chevron${toolsOpen ? " open" : ""}`}
                  aria-hidden="true"
                />
              </button>

              <div
                id="zd-mobile-tools-panel"
                className={`zd-mobile-nav-collapsible${toolsOpen ? " open" : ""}`}
                aria-hidden={!toolsOpen}
              >
                <div className="zd-mobile-nav-collapsible-inner">
                  <Link
                    href="/conversion"
                    className="zd-mobile-nav-all-tools"
                    onClick={closeDrawer}
                    tabIndex={toolsOpen ? 0 : -1}
                  >
                    View all tools
                    <ChevronRight size={15} aria-hidden="true" />
                  </Link>

                  {categories.map((category) => {
                    const categoryId = toDomId(category.id);
                    const categoryOpen = openCategories.includes(category.id);
                    const CategoryIcon = category.icon;

                    return (
                      <div key={category.id} className="zd-mobile-nav-group">
                        <button
                          type="button"
                          className="zd-mobile-nav-group-toggle zd-mobile-nav-category-toggle"
                          onClick={() => toggleCategory(category.id)}
                          aria-expanded={categoryOpen}
                          aria-controls={`zd-mobile-category-${categoryId}`}
                          tabIndex={toolsOpen ? 0 : -1}
                        >
                          <CategoryIcon
                            size={18}
                            strokeWidth={2.1}
                            aria-hidden="true"
                            style={{ color: category.iconColor }}
                          />
                          <span>{category.name}</span>
                          <ChevronDown
                            size={16}
                            className={`zd-mobile-nav-chevron${categoryOpen ? " open" : ""}`}
                            aria-hidden="true"
                          />
                        </button>

                        <div
                          id={`zd-mobile-category-${categoryId}`}
                          className={`zd-mobile-nav-collapsible${categoryOpen ? " open" : ""}`}
                          aria-hidden={!categoryOpen}
                        >
                          <div className="zd-mobile-nav-collapsible-inner">
                            {category.groups.map((group) => {
                              const groupDomId = toDomId(group.id);
                              const groupOpen = openGroups.includes(group.id);

                              return (
                                <div key={group.id} className="zd-mobile-nav-subgroup">
                                  <button
                                    type="button"
                                    className="zd-mobile-nav-group-toggle zd-mobile-nav-subgroup-toggle"
                                    onClick={() => toggleGroup(group.id)}
                                    aria-expanded={groupOpen}
                                    aria-controls={`zd-mobile-group-${groupDomId}`}
                                    tabIndex={toolsOpen && categoryOpen ? 0 : -1}
                                  >
                                    <span>{group.title}</span>
                                    <ChevronDown
                                      size={15}
                                      className={`zd-mobile-nav-chevron${groupOpen ? " open" : ""}`}
                                      aria-hidden="true"
                                    />
                                  </button>

                                  <div
                                    id={`zd-mobile-group-${groupDomId}`}
                                    className={`zd-mobile-nav-collapsible${groupOpen ? " open" : ""}`}
                                    aria-hidden={!groupOpen}
                                  >
                                    <div className="zd-mobile-nav-collapsible-inner">
                                      <div className="zd-mobile-nav-tool-list">
                                        {group.tools.map((tool) => (
                                          <ToolLink
                                            key={`${group.id}-${tool.id}-${tool.href}`}
                                            tool={tool}
                                            active={isToolActive(pathname, tool.href)}
                                            onClose={closeDrawer}
                                            tabIndex={toolsOpen && categoryOpen && groupOpen ? 0 : -1}
                                          />
                                        ))}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {MAIN_NAV_ITEMS.slice(1).map((link) => (
              <NavLink
                key={link.id}
                link={link}
                active={isNavItemActive(pathname, hash, link)}
                onClick={handleNavClick}
              />
            ))}

            <Link
              href={HELP_NAV_ITEM.href}
              className="zd-mobile-nav-link"
              onClick={closeDrawer}
            >
              <HelpIcon size={19} aria-hidden="true" />
              <span>Help</span>
            </Link>
          </nav>
        </div>

        <div className="zd-mobile-nav-footer">
          <Link
            href={GET_STARTED_NAV_ITEM.href}
            className="zd-mobile-nav-cta"
            onClick={(event) => handleNavClick(event, GET_STARTED_NAV_ITEM)}
          >
            Get Started
            <StartIcon size={18} aria-hidden="true" />
          </Link>
        </div>
      </div>
  ), [ToolsIcon, HelpIcon, StartIcon, finishClosing, handleNavClick, closeDrawer, pathname, hash, toolsActive, toolsOpen, categories, openCategories, openGroups, toggleCategory, toggleGroup]);

  if (!present || typeof document === "undefined") return null;

  return createPortal(
    <div className="zd-mobile-nav-root" data-open={visible && open} onClickCapture={handleLinkCapture}>
      <div className="zd-mobile-nav-overlay" onClick={closeDrawer} aria-hidden="true" />
      {drawerContent}
    </div>,
    document.body,
  );
}

function NavLink({
  link,
  active,
  onClick,
}: {
  link: NavItem;
  active: boolean;
  onClick: (event: React.MouseEvent<HTMLAnchorElement>, item: NavItem) => void;
}) {
  const Icon = link.icon;
  return (
    <Link
      href={link.href}
      className={`zd-mobile-nav-link${active ? " active" : ""}`}
      aria-current={active ? "page" : undefined}
      onClick={(event) => onClick(event, link)}
    >
      <Icon size={19} aria-hidden="true" />
      <span>{link.label}</span>
    </Link>
  );
}

function ToolLink({
  tool,
  active,
  onClose,
  tabIndex,
}: {
  tool: MobileTool;
  active: boolean;
  onClose: () => void;
  tabIndex: number;
}) {
  const Icon = tool.icon;
  const content = (
    <>
      <Icon size={16} strokeWidth={2} aria-hidden="true" style={{ color: tool.iconColor }} />
      <span>{tool.name}</span>
      {!tool.available && <span className="zd-mobile-nav-tool-status">Soon</span>}
    </>
  );

  if (!tool.available) {
    return (
      <div
        className={`zd-mobile-nav-tool disabled${active ? " active" : ""}`}
        data-href={tool.href}
        aria-disabled="true"
        tabIndex={-1}
      >
        {content}
      </div>
    );
  }

  return (
    <Link
      href={tool.href}
      className={`zd-mobile-nav-tool${active ? " active" : ""}`}
      onClick={onClose}
      tabIndex={tabIndex}
    >
      {content}
    </Link>
  );
}
