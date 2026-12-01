/** Audit log filter parsing shared by the Dnevnik page and its CSV export. */
export const AUDIT_ACTION_PREFIX = {
  settings: "settings.",
  user: "user.",
  manual: "user.manual",
  banner: "banner.",
  admin: "admin.",
  migrate: "migrate",
} as const;
export type AuditActionGroup = keyof typeof AUDIT_ACTION_PREFIX;
export const AUDIT_PERIODS = [7, 30, 90, 365] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AuditQuery = { q: string; actor: string | null; group: AuditActionGroup | null; days: number; page: number };

export function parseAuditQuery(sp: Record<string, string | undefined>): AuditQuery {
  const group = sp.action && sp.action in AUDIT_ACTION_PREFIX ? (sp.action as AuditActionGroup) : null;
  const days = Number(sp.days);
  return {
    q: (sp.q ?? "").slice(0, 100),
    actor: sp.actor && UUID.test(sp.actor) ? sp.actor : null,
    group,
    days: (AUDIT_PERIODS as readonly number[]).includes(days) ? days : 30,
    page: Math.max(1, Math.min(10_000, Number.parseInt(sp.page ?? "1", 10) || 1)),
  };
}

export function auditQueryString(q: AuditQuery, patch: Partial<Record<"page", number>> = {}): string {
  const params = new URLSearchParams();
  if (q.q) params.set("q", q.q);
  if (q.actor) params.set("actor", q.actor);
  if (q.group) params.set("action", q.group);
  if (q.days !== 30) params.set("days", String(q.days));
  const page = patch.page ?? q.page;
  if (page > 1) params.set("page", String(page));
  const s = params.toString();
  return s ? `?${s}` : "";
}
