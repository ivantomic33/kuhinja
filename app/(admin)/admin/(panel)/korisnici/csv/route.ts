import { withApiErrors } from "@/lib/server/api";
import { hitRateLimit } from "@/lib/security/rate-limit";
import { NextResponse, type NextRequest } from "next/server";
import { planLabel } from "@/components/admin/ui";
import { toCsv } from "@/lib/admin/csv";
import { formatDateTime } from "@/lib/admin/format";
import { getAdminIdentity, requestMeta } from "@/lib/admin/guard";
import { loadAccounts, type AccountRow } from "@/lib/admin/loaders";
import { roleAtLeast } from "@/lib/admin/roles";
import { ACCOUNTS_CSV_MAX_ROWS } from "@/lib/admin/stats-filters";
import { srAdmin } from "@/lib/i18n/sr-admin";

export const dynamic = "force-dynamic";

const PLAN_FILTERS = ["free", "pro", "business"];
const SOURCE_FILTERS = ["paddle", "manual", "free"];
const STATUS_FILTERS = ["active", "past_due", "manual_expired", "unconfirmed", "suspended"];
const PAGE = 100; // admin_list_accounts caps p_limit at 100.

function single(sp: URLSearchParams, key: string, allowed?: string[]): string | null {
  const values = sp.getAll(key);
  if (values.length !== 1) return null;
  const value = values[0];
  if (allowed && !allowed.includes(value)) return null;
  return value;
}

const notFound = () => new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/**
 * CSV export of the account list with the current filters (owner + support).
 * Names and emails leave the panel, so every export writes an audit row
 * (admin_log_export, marked dangerous) BEFORE the file is returned.
 */
async function handleGET(request: NextRequest) {
  const identity = await getAdminIdentity();
  if (identity.state !== "ok" || !roleAtLeast(identity.role, "support")) return notFound();

  if (!(await hitRateLimit({ bucket: "admin:export", limit: 5, windowSeconds: 60, failClosed: true }, identity.userId))) {
    return new NextResponse("Too many requests", { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "60" } });
  }
  const sp = request.nextUrl.searchParams;
  const search = (single(sp, "q") ?? "").slice(0, 100);
  const plan = single(sp, "plan", PLAN_FILTERS);
  const source = single(sp, "source", SOURCE_FILTERS);
  const status = single(sp, "status", STATUS_FILTERS);

  const rows: AccountRow[] = [];
  for (let offset = 0; offset < ACCOUNTS_CSV_MAX_ROWS; offset += PAGE) {
    const page = await loadAccounts(identity, { search, plan, source, status, limit: PAGE, offset });
    if (!page.data) return new NextResponse("Error", { status: 500, headers: { "Cache-Control": "no-store" } });
    rows.push(...page.data.rows);
    if (page.data.rows.length < PAGE || rows.length >= page.data.total) break;
  }

  const filters = [search && `q=${search}`, plan && `plan=${plan}`, source && `source=${source}`, status && `status=${status}`]
    .filter(Boolean)
    .join(", ");
  const meta = await requestMeta();
  const { error } = await identity.supabase.rpc("admin_log_export", {
    p_kind: "accounts",
    p_rows: rows.length,
    p_filters: filters,
    p_ip: meta.ip,
    p_user_agent: meta.userAgent,
  });
  if (error) {
    // No audit row → no file.
    console.error("[admin:export]", error.code, error.message);
    return new NextResponse("Error", { status: 500, headers: { "Cache-Control": "no-store" } });
  }

  const k = srAdmin.korisnici;
  const csv = toCsv(
    [...k.csvHeaders],
    rows.map((r) => [
      r.name ?? "",
      r.email ?? "",
      r.venue ?? "",
      planLabel(r.plan),
      r.source,
      k.status[r.status] ?? r.status,
      formatDateTime(r.created_at),
      r.last_sign_in_at ? formatDateTime(r.last_sign_in_at) : "",
      r.user_id,
    ]),
  );
  const day = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="foodrino-korisnici-${day}.csv"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

export const GET = withApiErrors(handleGET);
