import type { ReactNode } from "react";
import { SettingsNav, SettingsSectionHead } from "@/components/settings/SettingsNav";
import { PageHeader } from "@/components/ui/PageHeader";
import { hasMinRole, ROLE_LABEL } from "@/lib/auth/permissions";
import { settingsPagesSr as S } from "@/lib/i18n/settings-pages";
import { getSettingsVenues } from "@/lib/settings/venue-server";
import { resolveActiveWorkspace } from "@/lib/workspace/server";
import "@/components/settings/settings.css";

/**
 * Podešavanja shell (§9.12): header + sub-nav (Restoran, Tim i uloge, Paket i
 * naplata, Moj nalog i bezbednost, Opasna zona for the owner). Obaveštenja is
 * not built (D12). A cook sees only "Moj nalog" without the sub-nav.
 * The side column adds a venue identity card above the sub-nav (≥1024 px).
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
  const venueName = venue?.name || active?.name || null;
  const initial = (venueName ?? S.title).trim().charAt(0).toUpperCase();
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <PageHeader title={S.title} lead={[venueName, S.leadSuffix]} />
      <div className="st-layout">
        <aside className="st-side">
          <div className="st-ident">
            <span className="st-ident-av" aria-hidden="true">{initial}</span>
            <div className="min-w-0">
              <b className="block truncate">{venueName ?? S.title}</b>
              {active ? <small>{S.roleLead} · {ROLE_LABEL[active.role]}</small> : null}
            </div>
          </div>
          <SettingsNav showDanger={active?.role === "owner"} />
        </aside>
        <div className="st-body">
          <SettingsSectionHead />
          {children}
        </div>
      </div>
    </div>
  );
}
