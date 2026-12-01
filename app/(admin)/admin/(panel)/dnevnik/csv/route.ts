import { NextResponse, type NextRequest } from "next/server";
import { AUDIT_ACTION_PREFIX, parseAuditQuery } from "@/lib/admin/audit-filters";
import { toCsv } from "@/lib/admin/csv";
import { formatDateTime } from "@/lib/admin/format";
import { getAdminIdentity } from "@/lib/admin/guard";
import { loadAudit } from "@/lib/admin/loaders";
import { ADMIN_ROLE_LABEL, isAdminRole, roleAtLeast } from "@/lib/admin/roles";
import { sr } from "@/lib/i18n/sr";

export const dynamic = "force-dynamic";

const MAX_ROWS = 5000;

/**
 * CSV export of the audit log (§18 Q13/Q17 defaults: owner + support).
 * Server-side auth here (route handlers are not covered by the layout), and
 * the RPC checks role + aal2 again. Cells are formula-escaped.
 */
export async function GET(request: NextRequest) {
  const identity = await getAdminIdentity();
  if (identity.state !== "ok" || !roleAtLeast(identity.role, "support")) {
    return new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const query = parseAuditQuery(Object.fromEntries(request.nextUrl.searchParams.entries()));
  const result = await loadAudit(identity, {
    search: query.q,
    actor: query.actor,
    action: query.group ? AUDIT_ACTION_PREFIX[query.group] : null,
    days: query.days,
    limit: MAX_ROWS,
    offset: 0,
  });
  if (!result.data) {
    return new NextResponse("Error", { status: 500, headers: { "Cache-Control": "no-store" } });
  }
  const csv = toCsv(
    [...sr.admin.dnevnik.csvHeaders],
    result.data.rows.map((r) => [
      r.actor_id ? r.actor : sr.admin.dnevnik.system,
      isAdminRole(r.actor_role) ? ADMIN_ROLE_LABEL[r.actor_role] : "",
      r.summary,
      formatDateTime(r.at),
      r.reason,
      r.ip ?? "",
      r.action,
      r.target_id ?? "",
    ]),
  );
  const day = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="treuplate-dnevnik-${day}.csv"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
