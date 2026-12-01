"use client";

import { useEffect } from "react";
import type { Role } from "@/lib/auth/permissions";
import { canSeeCosts } from "@/lib/auth/permissions";
import { clearOfflineCache } from "@/lib/offline/cache";

export const SHELL_ROLE_KEY = "treuplate.shell-role";

/**
 * §6.3 step 3: the offline cache (idb-keyval, recipes + ingredient prices) is
 * cleared when the server-resolved role changes, and always for a cook who has
 * not been checked on this device yet. Sign-out already wipes everything
 * (clearClientUserState). The sync queue is left alone (pending checklist work).
 */
export function shouldClearOfflineCache(previous: string | null, role: Role): boolean {
  if (previous === role) return false;
  return previous !== null || !canSeeCosts(role);
}

export function OfflineRoleGuard({ role, workspaceKey }: { role: Role; workspaceKey: string }) {
  useEffect(() => {
    let previous: string | null = null;
    const key = `${SHELL_ROLE_KEY}:${workspaceKey}`;
    try {
      previous = window.localStorage.getItem(key);
    } catch {
      previous = null;
    }
    if (!shouldClearOfflineCache(previous, role)) return;
    void clearOfflineCache()
      .catch(() => undefined)
      .finally(() => {
        try {
          window.localStorage.setItem(key, role);
        } catch {
          // Private mode: clear again next time (safe default).
        }
      });
  }, [role, workspaceKey]);
  return null;
}
