"use client";

import { createContext, useContext, type ReactNode } from "react";

const NonceContext = createContext<string | undefined>(undefined);

/** Per-request CSP nonce for client libraries that inject <style> tags (NumberFlow). */
export function NonceProvider({ nonce, children }: { nonce?: string; children: ReactNode }) {
  return <NonceContext.Provider value={nonce}>{children}</NonceContext.Provider>;
}

let pageNonce: string | undefined;

export function useNonce() {
  const nonce = useContext(NonceContext);
  if (typeof document === "undefined") return nonce;
  // Server actions / router.refresh() re-render the root layout with a fresh request nonce,
  // but the page's CSP only accepts the one it loaded with (else NumberFlow shows 0-9).
  return (pageNonce ??= document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce || nonce);
}
