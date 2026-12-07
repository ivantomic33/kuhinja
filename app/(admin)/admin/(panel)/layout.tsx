import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { AdminIcon, AdminLogo } from "@/components/admin/AdminIcon";
import { AdminBottomNav, AdminSideNav } from "@/components/admin/AdminNav";
import { Countdown } from "@/components/admin/Countdown";
import { AdminSearch } from "@/components/admin/AdminSearch";
import { StepUpProvider } from "@/components/admin/StepUp";
import { TurnOnConfirmationButton } from "@/components/admin/switches";
import { initials } from "@/components/admin/ui";
import { StaffTicketUpdates } from "@/components/support/StaffTicketUpdates";
import { formatNumericDate, formatTime } from "@/lib/admin/format";
import { requireAdminPage } from "@/lib/admin/guard";
import { ADMIN_ROLE_LABEL, adminNavFor, mobileNavFor, roleAtLeast, type AdminPageKey } from "@/lib/admin/roles";
import { getPublicSettings } from "@/lib/admin/settings";
import { srAdmin } from "@/lib/i18n/sr-admin";
import { countAdminSupportTickets } from "@/lib/support/loaders";

const t = srAdmin;

/**
 * Admin chrome (abar, yellow confirmation bar, sidebar, mobile nav). The
 * server gate runs here AND in every page / action / RPC.
 */
export default async function AdminPanelLayout({ children }: { children: ReactNode }) {
  const session = await requireAdminPage();
  const settings = await getPublicSettings();
  const isOwner = session.role === "owner";
  const canViewTickets = roleAtLeast(session.role, "support");
  const waitingTickets = canViewTickets ? (await countAdminSupportTickets(session.supabase, "waiting_support")) ?? 0 : 0;
  const confirmationOff = !settings.emailConfirmationRequired && Boolean(settings.emailConfirmationResumeAt);
  const flags: Partial<Record<AdminPageKey, boolean>> = {
    pristup: !settings.loginEnabled || !settings.signupEnabled || !settings.emailConfirmationRequired,
    odrzavanje: settings.maintenance.enabled,
  };
  const nav = adminNavFor(session.role);
  const { tabs, more } = mobileNavFor(session.role);
  const roleLabel = ADMIN_ROLE_LABEL[session.role];
  const me = initials(session.name);
  const stack = { "--stack": confirmationOff ? "78px" : "40px" } as CSSProperties;

  return (
    <StepUpProvider>
      {canViewTickets ? <StaffTicketUpdates /> : null}
      <div style={stack}>
        <div className="abar">
          <span className="tag">{t.chrome.tag}</span>
          <span className="who">
            <span className="hide-m">{t.chrome.panelPrefix}</span>
            <b>{session.name}</b>
          </span>
          <span className="rolechip">{roleLabel}</span>
          {canViewTickets ? <AdminSearch /> : null}
          <Link className="back" href="/dashboard">
            <AdminIcon name="arrow" />
            <span>{t.chrome.back}</span>
          </Link>
        </div>
        {confirmationOff && settings.emailConfirmationResumeAt ? (
          <div className="ybar" role="status">
            <AdminIcon name="alert" />
            <span>
              <b>{t.ybar.title}</b>
              <span className="hide-s">
                {t.ybar.resumes(formatNumericDate(settings.emailConfirmationResumeAt), formatTime(settings.emailConfirmationResumeAt))}
              </span>{" "}
              {t.ybar.left} <Countdown until={settings.emailConfirmationResumeAt} />
            </span>
            {isOwner ? <TurnOnConfirmationButton className="ybar-link" /> : null}
          </div>
        ) : null}
        <header className="mtop">
          <Link className="logo" href="/admin">
            <AdminLogo />
          </Link>
          <span className="avatar" style={{ background: "var(--adm-soft)", color: "var(--adm-ink)" }}>
            {me}
          </span>
        </header>
        <div className="shell">
          <AdminSideNav items={nav} flags={flags} waitingTickets={waitingTickets} roleLabel={roleLabel} name={session.name} email={session.email} initials={me} />
          <main className="main" id="main">
            {children}
          </main>
        </div>
        <AdminBottomNav tabs={tabs} more={more} flags={flags} waitingTickets={waitingTickets} />
      </div>
    </StepUpProvider>
  );
}
