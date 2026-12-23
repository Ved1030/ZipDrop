"use client";

import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";

export function isEditorWorkspace(pathname: string | null) {
  return pathname === "/editor" || pathname === "/image-tools/editor";
}

function subscribe(callback: () => void) {
  const query = window.matchMedia("(min-width: 768px)");
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}
const desktopSnapshot = () => window.matchMedia("(min-width: 768px)").matches;
const serverSnapshot = () => false;

type Targets = {
  desktop: boolean;
  active: boolean;
  setActive: (active: boolean) => void;
  navbar: HTMLDivElement | null;
  navigation: HTMLDivElement | null;
  settings: HTMLDivElement | null;
  information: HTMLDivElement | null;
};
const HostContext = createContext<Targets | null>(null);
export const useToolPageHost = () => useContext(HostContext);

// The rails share a containing block with the entire page, ending before the footer.
export default function ToolPageHost({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const desktop = useSyncExternalStore(subscribe, desktopSnapshot, serverSnapshot);
  const [layoutActive, setActive] = useState(false);
  const active = layoutActive && !isEditorWorkspace(pathname);
  const [navbar, setNavbar] = useState<HTMLDivElement | null>(null);
  const [navigation, setNavigation] = useState<HTMLDivElement | null>(null);
  const [settings, setSettings] = useState<HTMLDivElement | null>(null);
  const [information, setInformation] = useState<HTMLDivElement | null>(null);
  return <HostContext.Provider value={{ desktop, active, setActive, navbar, navigation, settings, information }}>
    <div className="zw-page-host" data-active={active}>
      <div className="zw-page-navbar" ref={setNavbar}/>
      <div className="zw-page-layout">
        <div className="zw-page-navigation" ref={setNavigation}/>
        <div className="zw-page-main">{children}</div>
        <div className="zw-page-settings">
          <div ref={setSettings}/>
          <div ref={setInformation}/>
        </div>
      </div>
    </div>
  </HostContext.Provider>;
}

export function ToolWorkspaceInformation({ children }: { children: ReactNode }) {
  const host = useToolPageHost();
  const content = <section className="zd-tool-info-row zw-information" aria-label="Tool information">{children}</section>;
  return host?.desktop && host.information ? createPortal(content, host.information) : content;
}
