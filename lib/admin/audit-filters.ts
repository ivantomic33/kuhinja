/** Audit log filter parsing shared by the Dnevnik page and its CSV export. */
export const AUDIT_ACTION_PREFIX = {
  settings: "settings.",
  user: "user.",
  manual: "user.manual",
  banner: "banner.",
  admin: "admin.",
  support: "support.",
  migrate: "migrate",
} as const;
export type AuditActionGroup = keyof typeof AUDIT_ACTION_PREFIX;
export const AUDIT_PERIODS = [7, 30, 90, 365] as const;
export const AUDIT_CSV_MAX_ROWS = 5000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AuditQuery = { q: string; actor: string | null; group: AuditActionGroup | null; days: number; page: number };

type AuditParams = Record<string, string | string[] | undefined>;

export function parseAuditQuery(sp: AuditParams | URLSearchParams): AuditQuery {
  function single(key: string) {
    if (sp instanceof URLSearchParams) {
      const values = sp.getAll(key);
      return values.length === 1 ? values[0] : undefined;
    }
    const value = sp[key];
    return typeof value === "string" ? value : undefined;
  }

  const action = single("action");
  const actor = single("actor");
  const group = action && Object.hasOwn(AUDIT_ACTION_PREFIX, action) ? (action as AuditActionGroup) : null;
  const days = Number(single("days"));
  return {
    q: (single("q") ?? "").slice(0, 100),
    actor: actor && UUID.test(actor) ? actor : null,
    group,
    days: (AUDIT_PERIODS as readonly number[]).includes(days) ? days : 30,
    page: Math.max(1, Math.min(10_000, Number.parseInt(single("page") ?? "1", 10) || 1)),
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
