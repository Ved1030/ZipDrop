"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import ZipDropLogo from "./brand/ZipDropLogo";
import { createPortal } from "react-dom";
import { useToolPageHost } from "./tool/ToolPageHost";
import { MegaMenu, ToolsDropdownButton } from "./navbar/MegaMenu";
import MobileNavDrawer from "./navbar/MobileNavDrawer";
import {
  GET_STARTED_NAV_ITEM,
  HELP_NAV_ITEM,
  PRIMARY_NAV_ITEMS,
  TOOLS_NAV_ITEM,
  isNavItemActive,
  type NavItem,
} from "./navbar/navigation";

export default function Navbar() {
  const toolHost = useToolPageHost();
  const pathname = usePathname();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [toolsDropdownOpen, setToolsDropdownOpen] = useState(false);
  const [browsedCategory, setBrowsedCategory] = useState<string>();
  const [hash, setHash] = useState("");
  const toolsButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const updateHash = () => setHash(window.location.hash);
    updateHash();
    window.addEventListener("hashchange", updateHash);
    return () => window.removeEventListener("hashchange", updateHash);
  }, []);

  const syncHash = useCallback((href: string) => {
    const nextHash = href.includes("#") ? `#${href.split("#")[1]}` : "";
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, "", `${window.location.pathname}${nextHash}`);
    }
    setHash(nextHash);
  }, []);

  const handleNavClick = useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>, item: NavItem) => {
      setIsMobileMenuOpen(false);
      setToolsDropdownOpen(false);
      if (!item.sectionId) return;

      const element = document.getElementById(item.sectionId);
      if (element) {
        event.preventDefault();
        element.scrollIntoView({ behavior: "smooth" });
        syncHash(item.href);
      }
    },
    [syncHash],
  );

  const closeMobileMenu = useCallback(() => setIsMobileMenuOpen(false), []);
  const closeToolsDropdown = useCallback(() => setToolsDropdownOpen(false), []);

  const StartIcon = GET_STARTED_NAV_ITEM.icon;

  const header = (
    <header className="zd-site-header">
      <nav className="zd-main-nav" aria-label="Main navigation">
        <Link href="/" className="zd-nav-logo" aria-label="ZipDrop home">
          <ZipDropLogo size="small" />
        </Link>

        <div className="zd-nav-center">
          {PRIMARY_NAV_ITEMS.map((item) => {
            if (item.id === TOOLS_NAV_ITEM.id) {
              return (
                <div className="zd-nav-tools" key={item.id}>
                  <ToolsDropdownButton
                    ref={toolsButtonRef}
                    onClick={() => {
                      if (!toolsDropdownOpen) setBrowsedCategory(undefined);
                      setToolsDropdownOpen(!toolsDropdownOpen);
                    }}
                    isOpen={toolsDropdownOpen}
                    active={isNavItemActive(pathname, hash, item)}
                  />
                </div>
              );
            }

            return (
              <Link
                key={item.id}
                href={item.href}
                className={`zd-nav-link${isNavItemActive(pathname, hash, item) ? " active" : ""}`}
                aria-current={isNavItemActive(pathname, hash, item) ? "page" : undefined}
                onClick={(event) => handleNavClick(event, item)}
              >
                {item.label}
              </Link>
            );
          })}
        </div>

        <div className="zd-nav-actions">
          <Link
            href={HELP_NAV_ITEM.href}
            className="zd-nav-link zd-nav-help-link"
          >
            Help
          </Link>

          <Link
            href={GET_STARTED_NAV_ITEM.href}
            className="zd-nav-cta"
            onClick={(event) => handleNavClick(event, GET_STARTED_NAV_ITEM)}
          >
            Get Started
            <StartIcon size={16} strokeWidth={2.4} aria-hidden="true" />
          </Link>

          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setIsMobileMenuOpen((value) => !value)}
            aria-label={isMobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={isMobileMenuOpen}
            aria-controls="zd-mobile-nav-drawer"
          >
            <Menu size={22} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>
      </nav>

      <MegaMenu
        isOpen={toolsDropdownOpen}
        onClose={closeToolsDropdown}
        triggerRef={toolsButtonRef}
        browsedCategory={browsedCategory}
        onCategoryChange={setBrowsedCategory}
      />

      <MobileNavDrawer open={isMobileMenuOpen} onClose={closeMobileMenu} />
    </header>
  );
  return toolHost?.active && toolHost.desktop && toolHost.navbar
    ? createPortal(header, toolHost.navbar) : header;
}
