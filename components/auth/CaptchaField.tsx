"use client";

import { useEffect, useRef, useState } from "react";
import {
  TURNSTILE_SCRIPT_SRC,
  TURNSTILE_SITE_KEY,
  type CaptchaAction,
} from "@/lib/security/captcha-config";
import { sr } from "@/lib/i18n/sr";

type TurnstileRenderOptions = {
  sitekey: string;
  action?: string;
  theme?: "auto" | "light" | "dark";
  size?: "normal" | "flexible" | "compact";
  appearance?: "always" | "execute" | "interaction-only";
  callback?: (token: string) => void;
  "expired-callback"?: () => void;
  "error-callback"?: () => void;
  "timeout-callback"?: () => void;
};

type TurnstileApi = {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/** True when the build has a Turnstile site key (forms then require a token). */
export const captchaRequired = TURNSTILE_SITE_KEY !== "";

let scriptPromise: Promise<void> | null = null;

/**
 * Inject api.js once. Created from our nonce'd bundle, so the CSP's
 * 'strict-dynamic' trusts it; frame-src allows the challenge iframe.
 */
function loadTurnstile(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.turnstile) return Promise.resolve();
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      script.remove();
      reject(new Error("turnstile script failed to load"));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/**
 * Cloudflare Turnstile widget. Renders nothing when no site key is configured.
 * Tokens are single-use: bump `resetSignal` after every server round trip so
 * the next submit gets a fresh one.
 */
export function CaptchaField({ action, onToken, resetSignal = 0 }: {
  action: CaptchaAction;
  onToken: (token: string | null) => void;
  resetSignal?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!captchaRequired) return;
    let cancelled = false;
    loadTurnstile()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) return;
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          action,
          theme: "auto",
          size: "flexible",
          appearance: "interaction-only",
          callback: (token) => onTokenRef.current(token),
          "expired-callback": () => onTokenRef.current(null),
          "timeout-callback": () => onTokenRef.current(null),
          "error-callback": () => onTokenRef.current(null),
        });
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
      const id = widgetIdRef.current;
      widgetIdRef.current = null;
      if (id) window.turnstile?.remove(id);
    };
  }, [action]);

  useEffect(() => {
    if (!resetSignal) return;
    onTokenRef.current(null);
    const id = widgetIdRef.current;
    if (id) window.turnstile?.reset(id);
  }, [resetSignal]);

  if (!captchaRequired) return null;
  return (
    <div>
      <div ref={containerRef} />
      {loadFailed ? (
        <p role="alert" className="text-sm text-danger-text">
          {sr.auth.errors.captchaUnavailable}
        </p>
      ) : null}
    </div>
  );
}
