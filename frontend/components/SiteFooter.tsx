"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, Mail, Scale, Wrench } from "lucide-react";
import { CONTACT_EMAIL, FOOTER_DESCRIPTION } from "@/lib/site";
import ZipDropLogo from "./brand/ZipDropLogo";

const TOOL_LINKS = [
  { href: "/conversion", label: "Conversion Tools" },
  { href: "/pdf-tools", label: "PDF Tools" },
  { href: "/document-tools", label: "Document Tools" },
  { href: "/image-tools", label: "Image Tools" },
  { href: "/compression", label: "Compression Tools" },
  { href: "/text-tools", label: "Text Tools" },
  { href: "/utility-tools", label: "Utility Tools" },
  { href: "/editor", label: "Online Editor" },
  { href: "/zipdrop-live", label: "ZipDrop Live" },
  { href: "/image-tools/background-remover", label: "Background Remover" },
];

const COMPANY_LINKS = [
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
  { href: "/blog", label: "Blog" },
];

const LEGAL_LINKS = [
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Use" },
];

function FooterHeading({ icon: Icon, children }: { icon: typeof Wrench; children: React.ReactNode }) {
  return (
    <h2 className="zd-footer-heading">
      <Icon size={17} strokeWidth={1.8} aria-hidden="true" />
      <span>{children}</span>
    </h2>
  );
}

export default function SiteFooter({ showOnEditorLanding = false }: { showOnEditorLanding?: boolean }) {
  const pathname = usePathname();

  if (pathname?.startsWith("/editor") && !showOnEditorLanding) return null;

  return (
    <footer className="zd-site-footer">
      <div className="zd-footer-inner">
        <div className="zd-footer-grid">
          <section className="zd-footer-brand" aria-label="ZipDrop information">
            <Link href="/" className="zd-footer-logo" aria-label="ZipDrop home">
              <ZipDropLogo size="small" />
            </Link>
            <p className="zd-footer-description">{FOOTER_DESCRIPTION}</p>
            <a className="zd-footer-email" href={`mailto:${CONTACT_EMAIL}`}>
              <Mail size={16} strokeWidth={1.8} aria-hidden="true" />
              <span>{CONTACT_EMAIL}</span>
            </a>
          </section>

          <nav className="zd-footer-column" aria-label="Tools">
            <FooterHeading icon={Wrench}>Tools</FooterHeading>
            <div className="zd-footer-links">
              {TOOL_LINKS.map((item) => (
                <Link key={item.href} href={item.href} className="zd-footer-link">
                  {item.label}
                </Link>
              ))}
            </div>
          </nav>

          <nav className="zd-footer-column" aria-label="Company">
            <FooterHeading icon={Building2}>Company</FooterHeading>
            <div className="zd-footer-links">
              {COMPANY_LINKS.map((item) => (
                <Link key={item.href} href={item.href} className="zd-footer-link">
                  {item.label}
                </Link>
              ))}
              <Link className="zd-footer-link" href="/feedback">
                Send Feedback
              </Link>
            </div>
          </nav>

          <nav className="zd-footer-column" aria-label="Legal">
            <FooterHeading icon={Scale}>Legal</FooterHeading>
            <div className="zd-footer-links">
              {LEGAL_LINKS.map((item) => (
                <Link key={item.href} href={item.href} className="zd-footer-link">
                  {item.label}
                </Link>
              ))}
            </div>
          </nav>
        </div>
      </div>

      <div className="zd-footer-bottom-section">
        <div className="zd-footer-inner zd-footer-bottom-inner">
          <div className="zd-footer-bottom">
            <p className="zd-footer-copyright">© {new Date().getFullYear()} ZipDrop. All rights reserved.</p>
            <a className="zd-footer-contact-badge" href={`mailto:${CONTACT_EMAIL}`}>
              <Mail size={16} strokeWidth={1.8} aria-hidden="true" />
              <span>{CONTACT_EMAIL}</span>
            </a>
          </div>

          <p className="zd-footer-disclaimer">
            ZipDrop is an independent project and is not affiliated with Apple, Google, Microsoft, Snapdrop, or WeTransfer.
          </p>
        </div>
      </div>

      <style jsx global>{`
        .zd-site-footer {
          position: relative;
          margin-top: auto;
          border-top: 1px solid rgba(var(--brand-rgb),0.14);
          background: var(--footer-bg);
          color: var(--footer-link);
        }
        .zd-footer-inner {
          position: relative;
          width: min(1280px, calc(100% - 48px));
          margin: 0 auto;
          padding: 40px 0 32px;
        }
        .zd-footer-grid {
          display: grid;
          grid-template-columns: minmax(250px, 1.55fr) repeat(3, minmax(150px, 1fr));
          gap: 56px;
          align-items: start;
        }
        .zd-footer-brand { max-width: 360px; }
        .zd-footer-logo { display: inline-flex; margin-bottom: 20px; text-decoration: none; opacity: 1; filter: none; }
        .zd-footer-logo :global(*) { opacity: 1; filter: none; }
        .zd-footer-description {
          margin: 0;
          color: var(--footer-link);
          font-size: 14px;
          line-height: 1.75;
        }
        .zd-footer-email {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          margin-top: 22px;
          color: var(--footer-link);
          font-size: 14px;
          font-weight: 650;
          text-decoration: none;
        }
        .zd-site-footer a, .zd-site-footer a:visited { text-decoration: none; }
        .zd-footer-email, .zd-footer-email:visited, .zd-footer-contact-badge, .zd-footer-contact-badge:visited { color: var(--footer-link); }
        .zd-footer-email:hover, .zd-footer-link:hover, .zd-footer-contact-badge:hover { color: var(--footer-heading); }
        .zd-footer-column { min-width: 0; }
        .zd-footer-heading {
          display: flex;
          align-items: center;
          gap: 10px;
          margin: 1px 0 20px;
          color: var(--footer-heading);
          font-size: 13px;
          font-weight: 750;
          letter-spacing: .08em;
          text-transform: uppercase;
        }
        .zd-footer-heading span { color: var(--footer-heading); }
        .zd-footer-links { display: flex; flex-direction: column; gap: 13px; }
        .zd-footer-link, .zd-footer-link:visited {
          width: fit-content;
          color: var(--footer-link);
          font-size: 13px;
          line-height: 1.35;
          text-decoration: none;
          transition: color .18s ease, transform .18s ease;
        }
        .zd-footer-link:hover, .zd-footer-link:visited:hover { color: var(--footer-heading); transform: translateX(2px); }
        .zd-footer-bottom-section {
          background: var(--footer-bottom-bg);
          width: 100%;
        }
        .zd-footer-bottom-inner { padding: 18px 0 16px; }
        .zd-footer-bottom {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
        }
        .zd-footer-copyright { margin: 0; color: var(--footer-link); font-size: 12px; }
        .zd-footer-contact-badge {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 4px 0;
          border: 0;
          background: transparent;
          color: var(--footer-link);
          font-size: 12px;
          font-weight: 650;
          text-decoration: none;
          transition: color .18s ease;
        }
        .zd-footer-contact-badge:hover { color: var(--footer-heading); }
        .zd-footer-disclaimer {
          margin: 12px 0 0;
          color: var(--footer-link);
          font-size: 11px;
          line-height: 1.6;
        }
        @media (max-width: 900px) {
          .zd-footer-grid { grid-template-columns: minmax(220px, 1.5fr) repeat(2, minmax(150px, 1fr)); gap: 40px 28px; }
          .zd-footer-brand { grid-column: 1 / -1; max-width: 620px; }
        }
        @media (max-width: 560px) {
          .zd-footer-inner { width: min(100% - 32px, 420px) !important; padding: 28px 0 24px !important; }
          .zd-footer-bottom-inner { padding: 16px 0 !important; }
          .zd-footer-grid { grid-template-columns: 1fr 1fr; gap: 34px 22px; }
          .zd-footer-brand { grid-column: 1 / -1; }
          .zd-footer-bottom { align-items: flex-start; flex-direction: column; gap: 10px; }
        }
      `}</style>
    </footer>
  );
}
