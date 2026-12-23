"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, ChevronRight, Layers, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Settings2, Share2 } from "lucide-react";
import { TOOL_CATEGORIES } from "@/data/toolCategories";
import { TOOL_REGISTRY, type ToolCategoryId } from "@/config/toolRegistry";
import { isVisibleInToolMenu } from "@/components/navbar/navigation";
import { isEditorWorkspace, useToolPageHost } from "./ToolPageHost";
export { ToolWorkspaceInformation } from "./ToolPageHost";

const categoryIds: Record<ToolCategoryId, string> = {
  pdf: "pdf-tools", office: "conversion-tools", image: "image-tools",
  document: "document-tools", compression: "compression-tools", editing: "online-editor",
  text: "text-tools", utility: "utility-tools", sharing: "file-sharing",
};

// Match the navbar categories and supplement them from the same registry.
const categories = TOOL_CATEGORIES.map(category => {
  const tools = category.groups.flatMap(group => group.tools).filter(isVisibleInToolMenu);
  const hrefs = new Set(tools.map(tool => tool.href));
  const ids = new Set(tools.map(tool => tool.id));
  const extras = TOOL_REGISTRY.filter(tool => category.id !== "online-editor" && categoryIds[tool.category] === category.id
    && isVisibleInToolMenu(tool) && !hrefs.has(tool.href) && !ids.has(tool.id))
    .map(tool => ({ ...tool, available: true, comingSoon: false }));
  return { ...category, tools: [...tools, ...extras] };
});

const SettingsContext = createContext({ collapsed: false, toggle: () => {} });
const WorkspaceTargetContext = createContext<{
  target: HTMLDivElement | null;
  setTarget: (node: HTMLDivElement | null) => void;
}>({ target: null, setTarget: () => {} });

function subscribeDesktop(callback: () => void) {
  const query = window.matchMedia("(min-width: 768px)");
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}
function desktopSnapshot() { return window.matchMedia("(min-width: 768px)").matches; }
function mobileSnapshot() { return false; }

// Move existing actions without duplicating their controls or processing state.
export function ToolWorkspaceTarget() {
  const { setTarget } = useContext(WorkspaceTargetContext);
  return <div className="zw-action-target" ref={setTarget}/>;
}
export function ToolWorkspaceAction({ children }: { children: ReactNode }) {
  const { target } = useContext(WorkspaceTargetContext);
  const desktop = useSyncExternalStore(subscribeDesktop, desktopSnapshot, mobileSnapshot);
  return desktop && target ? createPortal(children, target) : children;
}

function ToolNavigationSidebar({ collapsed, toggle }: { collapsed: boolean; toggle: () => void }) {
  const pathname = usePathname();
  const activeCategory = categories.find(category => category.tools.some(tool => tool.href === pathname))?.id;
  const [expanded, setExpanded] = useState<string[]>(() => activeCategory ? [activeCategory] : []);
  useEffect(() => {
    if (activeCategory) setExpanded(current => current.includes(activeCategory) ? current : [...current, activeCategory]);
  }, [activeCategory]);
  return <nav className="zw-nav" data-collapsed={collapsed} aria-label="Tool navigation">
    <div className="zw-sidebar-head">
      {!collapsed && <strong>Tool navigation</strong>}
      <button type="button" onClick={toggle} aria-label={collapsed ? "Expand tool navigation" : "Collapse tool navigation"} aria-expanded={!collapsed}>
        {collapsed ? <PanelLeftOpen size={19}/> : <PanelLeftClose size={19}/>}
      </button>
    </div>
    {!collapsed && <div className="zw-nav-content">
      <Link className="zw-nav-link" href="/conversion"><Layers size={17}/>All Tools</Link>
      <Link className="zw-nav-link" href="/#share-receive"><Share2 size={17}/>File Sharing</Link>
      {categories.map(({ id, name, icon: Icon, tools }) => {
        const open = expanded.includes(id);
        return <div className="zw-category" key={id}>
          <button type="button" className="zw-category-toggle" aria-expanded={open}
            onClick={() => setExpanded(current => open ? current.filter(item => item !== id) : [...current, id])}>
            <Icon size={17}/><span>{name}</span>{open ? <ChevronDown size={15}/> : <ChevronRight size={15}/>}
          </button>
          {open && <div className="zw-category-tools">{tools.filter(tool => tool.available && !tool.comingSoon).map(tool => {
            const Icon = tool.icon ?? Layers;
            return <Link key={tool.id} href={tool.href} className="zw-nav-link"
              aria-current={pathname === tool.href ? "page" : undefined}>
              <Icon size={15} style={{ color: tool.iconColor }}/><span>{tool.name}</span>
            </Link>;
          })}</div>}
        </div>;
      })}
    </div>}
  </nav>;
}

export function ToolWorkspaceFrame({ children, hasSettings = true }: { children: ReactNode; hasSettings?: boolean }) {
  const editorWorkspace = isEditorWorkspace(usePathname());
  const host = useToolPageHost();
  const setActive = host?.setActive;
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    setActive?.(!editorWorkspace);
    return () => setActive?.(false);
  }, [setActive, editorWorkspace]);
  if (editorWorkspace) return <>{children}</>;
  const navigation = <ToolNavigationSidebar collapsed={navCollapsed} toggle={() => setNavCollapsed(value => !value)}/>;
  return <SettingsContext.Provider value={{ collapsed, toggle: () => setCollapsed(value => !value) }}>
    <WorkspaceTargetContext.Provider value={{ target, setTarget }}>
    <div className="zw-frame" data-nav-collapsed={navCollapsed} data-settings-collapsed={collapsed}
      data-has-settings={hasSettings}>
      {host?.desktop && host.navigation ? createPortal(navigation, host.navigation) : navigation}
      {!hasSettings && host?.desktop && host.settings && createPortal(
        <ToolSettingsSidebar>{null}</ToolSettingsSidebar>, host.settings)}
      {children}
    </div>
    </WorkspaceTargetContext.Provider>
  </SettingsContext.Provider>;
}

export function ToolSettingsSidebar({ children, className = "", title }: {
  children: ReactNode; className?: string; title?: string;
}) {
  const { collapsed, toggle } = useContext(SettingsContext);
  const host = useToolPageHost();
  const sidebar = <aside className={`zw-settings ${className}`} data-collapsed={collapsed} aria-label="Tool settings">
    <div className="zw-sidebar-head">
      {!collapsed && <strong><Settings2 size={17}/>{title ?? "Tool Settings"}</strong>}
      <button type="button" onClick={toggle} aria-label={collapsed ? "Expand tool settings" : "Collapse tool settings"} aria-expanded={!collapsed}>
        {collapsed ? <PanelRightOpen size={19}/> : <PanelRightClose size={19}/>}
      </button>
    </div>
    <div className="zw-settings-content">{children}</div>
  </aside>;
  return host?.desktop && host.settings ? createPortal(sidebar, host.settings) : sidebar;
}
