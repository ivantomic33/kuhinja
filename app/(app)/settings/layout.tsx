import type { ReactNode } from "react";
import { SettingsNav } from "@/components/settings/SettingsNav";
import { PageHeader } from "@/components/ui/PageHeader";
import { hasMinRole } from "@/lib/auth/permissions";
import { settingsPagesSr as S } from "@/lib/i18n/settings-pages";
import { getSettingsVenues } from "@/lib/settings/venue-server";
import { resolveActiveWorkspace } from "@/lib/workspace/server";
import "@/components/settings/settings.css";

/**
 * Podešavanja shell (§9.12): header + sub-nav (Restoran, Tim i uloge, Paket i
 * naplata, Moj nalog i bezbednost, Opasna zona for the owner). Obaveštenja is
 * not built (D12). A cook sees only "Moj nalog" without the sub-nav.
 */
export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const active = await resolveActiveWorkspace();
  const staff = active ? hasMinRole(active.role, "chef") : false;

  if (!staff) {
    return (
      <div className="flex min-w-0 flex-col gap-5">
        <PageHeader title={S.cookTitle} lead={[...S.cookLead]} />
        <div className="st-body">{children}</div>
      </div>
    );
  }

  const venue = (await getSettingsVenues())[0] ?? null;
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <PageHeader title={S.title} lead={[venue?.name || active?.name || null, S.leadSuffix]} />
      <div className="st-layout">
        <SettingsNav showDanger={active?.role === "owner"} />
        <div className="st-body">{children}</div>
      </div>
    </div>
  );
}
