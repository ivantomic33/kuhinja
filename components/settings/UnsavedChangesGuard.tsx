"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { settingsPagesSr } from "@/lib/i18n/settings-pages";

const copy = settingsPagesSr.leaveGuard;

/**
 * In-app navigation guard for Settings. `beforeunload` (SaveBar) only covers
 * reload / tab close; client-side <Link> navigation needs this. Active only
 * while a SaveBar is on screen (`[data-unsaved]`). Capture phase runs before
 * Next's Link handler, so stopping the event keeps the route unchanged.
 */
export function UnsavedChangesGuard() {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!document.querySelector("[data-unsaved]")) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.hasAttribute("download")) return;
      if (anchor.target && anchor.target !== "_self") return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      event.preventDefault();
      event.stopPropagation();
      setPending(url.pathname + url.search + url.hash);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return (
    <ConfirmSheet
      open={pending !== null}
      onClose={() => setPending(null)}
      onConfirm={() => {
        const href = pending;
        setPending(null);
        if (href) router.push(href);
      }}
      title={copy.title}
      description={copy.text}
      confirmLabel={copy.confirm}
      cancelLabel={copy.stay}
      danger
    />
  );
}
