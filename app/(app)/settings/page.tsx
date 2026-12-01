import { redirect } from "next/navigation";
import { hasMinRole } from "@/lib/auth/permissions";
import { resolveActiveWorkspace } from "@/lib/workspace/server";

/** `/settings` opens the first tab: Restoran for chef+, Moj nalog for a cook (§9.12). */
export default async function SettingsIndexPage() {
  const active = await resolveActiveWorkspace();
  redirect(active && hasMinRole(active.role, "chef") ? "/settings/restoran" : "/settings/nalog");
}
