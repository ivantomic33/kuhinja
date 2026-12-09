import type { ReactNode } from "react";
import { SettingsHeader, SettingsNav } from "@/components/settings/SettingsNav";
import { UnsavedChangesGuard } from "@/components/settings/UnsavedChangesGuard";
import { hasMinRole, ROLE_LABEL } from "@/lib/auth/permissions";
import { settingsPagesSr as S } from "@/lib/i18n/settings-pages";
import { getSettingsVenues } from "@/lib/settings/venue-server";
import { resolveActiveWorkspace } from "@/lib/workspace/server";
import "@/components/settings/settings.css";

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : name.trim().slice(0, 2);
  return letters.toUpperCase();
}

/**
 * Podešavanja workspace: local sidebar (restaurant identity + grouped nav) and
 * a main column with a compact header. A cook sees only "Moj nalog" (no nav).
 * Nav visibility is cosmetic; every page re-checks the role on the server.
 */
export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const active = await resolveActiveWorkspace();
  const staff = active ? hasMinRole(active.role, "chef") : false;

  if (!staff) {
    return (
      <div className="stx is-solo">
        <div className="stx-main">
          <header className="stx-head">
            <h1 className="stx-title">{S.cookTitle}</h1>
            <p className="stx-lead">{S.cookLead[0]}</p>
          </header>
          <div className="stx-body">{children}</div>
        </div>
        <UnsavedChangesGuard />
      </div>
    );
  }

  const venue = (await getSettingsVenues())[0] ?? null;
  const venueName = venue?.name || active?.name || S.title;
  return (
    <div className="stx">
      <aside className="stx-side">
        <div className="stx-side-in">
          <div className="stx-ident">
            <span className="stx-ident-av" aria-hidden="true">{initialsOf(venueName)}</span>
            <div className="min-w-0">
              <b className="stx-ident-name">{venueName}</b>
              {active ? <small className="stx-ident-role">{ROLE_LABEL[active.role]}</small> : null}
            </div>
          </div>
          <SettingsNav showDanger={active?.role === "owner"} />
        </div>
      </aside>
      <div className="stx-main">
        <SettingsHeader />
        <div className="stx-body">{children}</div>
      </div>
      <UnsavedChangesGuard />
    </div>
  );
}
