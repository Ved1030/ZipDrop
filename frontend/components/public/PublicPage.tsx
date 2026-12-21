"use client";

import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import { HelpCircle, Heart, MessageCircle, Sparkles } from "lucide-react";

const PAGE_ICONS: Record<string, LucideIcon> = { sparkles: Sparkles, message: MessageCircle, help: HelpCircle, heart: Heart };

export default function PublicPage({
  eyebrow,
  title,
  description,
  icon,
  subtitle,
  hideIcon = false,
  className,
  children,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  description: string;
  icon: keyof typeof PAGE_ICONS;
  subtitle?: string;
  hideIcon?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const PageIcon = PAGE_ICONS[icon];
  return (
    <>
      <Navbar />
      <main className={`zd-public-page${className ? ` ${className}` : ""}`}>
        <div className="zd-public-container">
          <Link href="/" className="zd-public-back" aria-label="Back to ZipDrop home">
            <span aria-hidden="true">←</span> Back to home
          </Link>
          <header className="zd-public-hero">
            {!hideIcon ? <div className="zd-public-icon" aria-hidden="true"><PageIcon size={25} strokeWidth={1.8} /></div> : null}
            {eyebrow ? <p className="zd-public-eyebrow">{eyebrow}</p> : null}
            <h1>{title}</h1>
            {subtitle ? <p className="zd-public-subtitle">{subtitle}</p> : null}
            <p>{description}</p>
          </header>
          {children}
        </div>
      </main>
      <style jsx global>{`
        .zd-public-page {
          min-height: calc(100vh - 72px);
          background: linear-gradient(180deg, var(--bg-main) 0%, #ffffff 48%, var(--bg-main) 100%);
          color: var(--text-primary);
        }
        .zd-public-container {
          width: min(1120px, calc(100% - 40px));
          margin: 0 auto;
          padding: 28px 0 88px;
        }
        .zd-public-back {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          min-height: 40px;
          color: var(--text-secondary);
          font-size: 13px;
          font-weight: 600;
          text-decoration: none;
          transition: color .18s ease, transform .18s ease;
        }
        .zd-public-back:hover { color: var(--primary-teal); transform: translateX(-2px); }
        .zd-public-hero {
          max-width: 760px;
          margin: 22px auto 38px;
          text-align: center;
        }
        .zd-public-icon {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 54px;
          height: 54px;
          margin-bottom: 14px;
          border-radius: 16px;
          background: var(--teal-light);
          color: var(--primary-teal);
          box-shadow: 0 8px 22px rgba(var(--brand-rgb),.12);
        }
        .zd-public-eyebrow {
          margin: 0 0 8px;
          color: var(--primary-teal);
          font-size: 12px;
          font-weight: 750;
          letter-spacing: .12em;
          text-transform: uppercase;
        }
        .zd-public-hero h1 {
          margin: 0;
          color: var(--text-primary);
          font-size: clamp(32px, 5vw, 52px);
          font-weight: 750;
          letter-spacing: -.045em;
          line-height: 1.1;
        }
        .zd-public-hero > p:last-child {
          max-width: 680px;
          margin: 16px auto 0;
          color: var(--text-secondary);
          font-size: 17px;
          line-height: 1.65;
        }
        .zd-public-section { margin-top: 28px; }
        .zd-public-section h2 {
          margin: 0 0 10px;
          color: var(--text-primary);
          font-size: 22px;
          letter-spacing: -.02em;
        }
        .zd-public-section > p { margin: 0; color: var(--text-secondary); line-height: 1.75; }
        .zd-public-card {
          padding: 26px;
          border: 1px solid rgba(var(--brand-rgb),.13);
          border-radius: 18px;
          background: rgba(255, 255, 255, .92);
          box-shadow: 0 12px 32px rgba(var(--brand-rgb),.07);
        }
        .zd-public-card h2 { margin-top: 0; }
        .zd-public-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
        .zd-public-feature-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
        .zd-public-feature {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          min-height: 92px;
          padding: 16px;
          border: 1px solid var(--border);
          border-radius: 14px;
          background: #fff;
        }
        .zd-public-feature-icon { flex: 0 0 auto; color: var(--primary-teal); }
        .zd-public-feature h3 { margin: 0 0 4px; font-size: 14px; color: var(--text-primary); }
        .zd-public-feature p { margin: 0; color: var(--text-secondary); font-size: 13px; line-height: 1.5; }
        .zd-public-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 28px; margin: 14px 0 0; padding: 0; list-style: none; }
        .zd-public-list li { display: flex; gap: 9px; align-items: flex-start; color: var(--text-secondary); line-height: 1.6; }
        .zd-public-list li::before { content: "✓"; color: var(--primary-teal); font-weight: 800; }
        .zd-public-cta { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 30px; }
        .zd-public-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 46px;
          padding: 0 20px;
          border: 1px solid var(--primary-teal);
          border-radius: 11px;
          background: var(--primary-teal);
          color: #fff;
          font-size: 14px;
          font-weight: 700;
          text-decoration: none;
          cursor: pointer;
          transition: background .18s ease, box-shadow .18s ease, transform .18s ease;
        }
        .zd-public-button:hover { background: var(--primary-teal-hover); box-shadow: 0 8px 18px rgba(var(--brand-rgb),.2); transform: translateY(-1px); }
        .zd-public-button.secondary { background: #fff; color: var(--text-primary); border-color: var(--border); }
        .zd-public-button.secondary:hover { color: var(--primary-teal); border-color: rgba(var(--brand-rgb),.35); }
        .zd-form { display: flex; flex-direction: column; gap: 16px; }
        .zd-form-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
        .zd-form-field { display: flex; flex-direction: column; gap: 7px; }
        .zd-form-field label { color: var(--text-primary); font-size: 13px; font-weight: 650; }
        .zd-form-field input, .zd-form-field select, .zd-form-field textarea {
          width: 100%; box-sizing: border-box; border: 1px solid #d8e4e7; border-radius: 10px; background: #fff; color: var(--text-primary); font: inherit; font-size: 14px; outline: none; padding: 12px 13px; transition: border-color .18s ease, box-shadow .18s ease;
        }
        .zd-form-field input, .zd-form-field select { min-height: 46px; }
        .zd-form-field textarea { min-height: 132px; resize: vertical; line-height: 1.5; }
        .zd-form-field input:focus, .zd-form-field select:focus, .zd-form-field textarea:focus { border-color: var(--primary-teal); box-shadow: 0 0 0 3px rgba(var(--brand-rgb),.12); }
        .zd-form-hint { margin: 0; color: var(--text-muted); font-size: 12px; line-height: 1.5; }
        .zd-form-notice { margin: 0; padding: 12px 14px; border-radius: 10px; background: #fff8e9; color: #795c1e; font-size: 13px; line-height: 1.5; }
        .zd-form-notice.success { background: #edf9f6; color: #12675f; }
        .zd-form-notice.error { background: #fff2f1; color: #9a352f; }
        .zd-public-button:disabled { cursor: wait; opacity: .65; transform: none; box-shadow: none; }
        .zd-turnstile { min-height: 65px; }
        .zd-contact-method { display: flex; gap: 13px; padding: 16px 0; border-bottom: 1px solid var(--border); }
        .zd-contact-method:last-child { border-bottom: 0; }
        .zd-contact-method svg { flex: 0 0 auto; margin-top: 2px; color: var(--primary-teal); }
        .zd-contact-method h3 { margin: 0 0 4px; font-size: 15px; }
        .zd-contact-method p { margin: 0; color: var(--text-secondary); font-size: 13px; line-height: 1.6; }
        .zd-contact-method a { color: var(--primary-teal); font-weight: 650; text-decoration: none; }
        .zd-help-search { position: relative; margin-bottom: 18px; }
        .zd-help-search input { width: 100%; box-sizing: border-box; min-height: 48px; padding: 0 16px 0 44px; border: 1px solid #d8e4e7; border-radius: 11px; font: inherit; outline: none; }
        .zd-help-search svg { position: absolute; top: 15px; left: 15px; color: var(--primary-teal); }
        .zd-faq-list { display: flex; flex-direction: column; gap: 9px; }
        .zd-faq-item { border: 1px solid var(--border); border-radius: 12px; background: #fff; overflow: hidden; }
        .zd-faq-question { display: flex; align-items: center; justify-content: space-between; gap: 16px; width: 100%; min-height: 54px; padding: 14px 16px; border: 0; background: transparent; color: var(--text-primary); font: inherit; font-size: 14px; font-weight: 650; text-align: left; cursor: pointer; }
        .zd-faq-answer { margin: -2px 16px 16px; color: var(--text-secondary); font-size: 13px; line-height: 1.65; }
        .zd-rating { display: flex; gap: 6px; }
        .zd-rating button { width: 42px; height: 42px; border: 1px solid #d8e4e7; border-radius: 10px; background: #fff; color: #9babb0; cursor: pointer; }
        .zd-rating button.selected, .zd-rating button:hover { border-color: #f0ad32; background: #fff8e9; color: #e59a16; }
        .zd-rating svg { fill: currentColor; }
        @media (max-width: 760px) {
          .zd-public-container { width: min(100% - 32px, 620px); padding-top: 20px; }
          .zd-public-hero { margin-bottom: 28px; }
          .zd-public-grid, .zd-public-feature-grid, .zd-public-list, .zd-form-row { grid-template-columns: 1fr; }
          .zd-public-card { padding: 20px; }
        }
      `}</style>
    </>
  );
}
