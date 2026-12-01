import "server-only";
import { requireAdminPage, type AdminSession } from "@/lib/admin/guard";
import { ADMIN_NAV, canOpenAdminPage, type AdminPageKey } from "@/lib/admin/roles";

/**
 * Per-page server gate. The layout already requires an aal2 admin; every page
 * checks again (layouts are not a security boundary for RSC payloads) and
 * checks the page's minimum role. Denied pages render only the denied card.
 */
export async function adminPage(key: AdminPageKey): Promise<{ session: AdminSession; allowed: boolean; title: string }> {
  const item = ADMIN_NAV.find((n) => n.key === key)!;
  const session = await requireAdminPage(item.href);
  return { session, allowed: canOpenAdminPage(session.role, key), title: item.label };
}
