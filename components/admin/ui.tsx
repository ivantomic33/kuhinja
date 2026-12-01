import Link from "next/link";
import type { ReactNode } from "react";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { ADMIN_ROLE_LABEL, deniedAudience, type AdminPageKey, type AdminRole } from "@/lib/admin/roles";
import { sr } from "@/lib/i18n/sr";

/** Plan display metadata (labels, list prices, mockup colors). Display only. */
export const PLAN_META: Record<string, { label: string; price: number; color: string }> = {
  free: { label: "Free", price: 0, color: "#52525b" },
  starter: { label: "Starter", price: 990, color: "#a1a1aa" },
  pro: { label: "Pro", price: 1990, color: "#ff6b35" },
  team: { label: "Team", price: 3990, color: "#f59e0b" },
  business: { label: "Business", price: 5990, color: "#8b5cf6" },
};

export function planLabel(plan: string | null | undefined): string {
  const key = plan === "advanced" ? "business" : plan ?? "free";
  return PLAN_META[key]?.label ?? "Free";
}

const numberFormat = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });
/** “1.284” style thousands, as in the mockup. */
export function fmt(n: number | null | undefined): string {
  return numberFormat.format(Number(n ?? 0));
}

export function initials(name: string | null | undefined): string {
  return (name ?? "?")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function PageHead({ title, lead, readOnly = false, actions }: { title: string; lead: ReactNode; readOnly?: boolean; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>
          {title}
          {readOnly ? (
            <>
              {" "}
              <span className="ro">
                <AdminIcon name="lock" />
                {sr.admin.chrome.readOnly}
              </span>
            </>
          ) : null}
        </h1>
        <p className="lead">{lead}</p>
      </div>
      {actions ? <div className="acts">{actions}</div> : null}
    </div>
  );
}

export function PlanBadge({ plan, manual }: { plan: string; manual?: boolean }) {
  return (
    <>
      <span className="badge">{planLabel(plan)}</span>
      {manual ? (
        <>
          {" "}
          <span className="badge manual">{sr.admin.korisnici.manualBadge}</span>
        </>
      ) : null}
    </>
  );
}

/** Role-denied card (shot 51). The data is never sent: the page renders only this. */
export function DeniedCard({ role, page, pageTitle }: { role: AdminRole; page: AdminPageKey; pageTitle: string }) {
  const body = sr.admin.denied.body(ADMIN_ROLE_LABEL[role], pageTitle, deniedAudience(page));
  return (
    <div className="card noacc">
      <div className="ic">
        <AdminIcon name="lock" className="ico-6" />
      </div>
      <h1 style={{ fontSize: "var(--fs-xl)", fontWeight: 600 }}>{sr.admin.denied.title}</h1>
      <p className="muted" style={{ marginTop: 8 }}>
        {body[0]}
        <b>{body[1]}</b>
        {body[2]}
      </p>
      <Link className="btn btn-o" style={{ marginTop: 20 }} href="/admin">
        {sr.admin.denied.back}
      </Link>
    </div>
  );
}

export function LoadError() {
  return (
    <div className="callout w" role="alert">
      <AdminIcon name="alert" />
      <div>{sr.admin.pregled.loadError}</div>
    </div>
  );
}

/** Icon for an audit action key (mockup log icons). */
export function actionIcon(action: string): "shield" | "wrench" | "crown" | "ban" | "key" | "mail" | "bell" | "users" | "file" | "lock" {
  if (action.startsWith("settings.maintenance")) return "wrench";
  if (action.startsWith("settings.")) return "shield";
  if (action.startsWith("manual.")) return "crown";
  if (action.includes("suspend")) return "ban";
  if (action.includes("password")) return "key";
  if (action.includes("confirmation") || action.includes("email")) return "mail";
  if (action.startsWith("banner.")) return "bell";
  if (action.startsWith("admin.")) return "lock";
  if (action.startsWith("user.")) return "users";
  return "file";
}
