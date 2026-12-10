"use client";

import { useEffect, useRef, useState } from "react";

type TurnstileWidget = {
  render: (element: HTMLElement, options: { sitekey: string; callback: (token: string) => void; "expired-callback": () => void; "error-callback": () => void }) => string;
  reset: (widgetId?: string) => void;
  remove?: (widgetId?: string) => void;
};

declare global {
  interface Window { turnstile?: TurnstileWidget; }
}

export const TURNSTILE_TEST_SITE_KEY = "1x00000000000000000000AA";

export function getTurnstileSiteKey(): string {
  const configured = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || "";
  if (process.env.NODE_ENV !== "production") return TURNSTILE_TEST_SITE_KEY;
  if (!configured || configured === TURNSTILE_TEST_SITE_KEY) return "";
  return configured;
}

export default function TurnstileField({ onToken }: { onToken: (token: string) => void }) {
  const siteKey = getTurnstileSiteKey();
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | undefined>(undefined);
  const [scriptReady, setScriptReady] = useState(false);

  useEffect(() => {
    if (!siteKey) return;
    const existing = document.querySelector<HTMLScriptElement>('script[data-zipdrop-turnstile="true"]');
    if (existing) {
      if (window.turnstile) setScriptReady(true);
      else {
        const handleLoad = () => setScriptReady(true);
        existing.addEventListener("load", handleLoad, { once: true });
        return () => existing.removeEventListener("load", handleLoad);
      }
      return;
    }
    const handleLoad = () => setScriptReady(true);
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.dataset.zipdropTurnstile = "true";
    script.addEventListener("load", handleLoad, { once: true });
    document.head.appendChild(script);
    return () => script.removeEventListener("load", handleLoad);
  }, [siteKey]);

  useEffect(() => {
    if (!siteKey || !scriptReady || !window.turnstile || !containerRef.current || widgetIdRef.current) return;
    const widgetId = window.turnstile.render(containerRef.current, {
      sitekey: siteKey,
      callback: onToken,
      "expired-callback": () => onToken(""),
      "error-callback": () => onToken(""),
    });
    widgetIdRef.current = widgetId;
    return () => {
      if (widgetIdRef.current !== widgetId) return;
      window.turnstile?.remove?.(widgetId);
      widgetIdRef.current = undefined;
    };
  }, [onToken, scriptReady, siteKey]);

  if (!siteKey) return null;
  return <div ref={containerRef} className="zd-turnstile" aria-label="Human verification" />;
}
