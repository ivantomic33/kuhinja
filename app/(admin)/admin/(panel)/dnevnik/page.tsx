import Link from "next/link";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { DeniedCard, LoadError, PageHead, actionIcon, fmt, initials } from "@/components/admin/ui";
import { AUDIT_ACTION_PREFIX, AUDIT_CSV_MAX_ROWS, AUDIT_PERIODS, auditQueryString, parseAuditQuery } from "@/lib/admin/audit-filters";
import { formatRelativeDay } from "@/lib/admin/format";
import { loadAudit } from "@/lib/admin/loaders";
import { adminPage } from "@/lib/admin/page";
import { ADMIN_ROLE_LABEL, isAdminRole } from "@/lib/admin/roles";
import { srAdmin } from "@/lib/i18n/sr-admin";

const t = srAdmin.dnevnik;
const PAGE_SIZE = 25;

export default async function AdminAuditPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { session, allowed, title } = await adminPage("dnevnik");
  if (!allowed) return <DeniedCard role={session.role} page="dnevnik" pageTitle={title} />;
  const query = parseAuditQuery(await searchParams);
  const result = await loadAudit(session, {
    search: query.q,
    actor: query.actor,
    action: query.group ? AUDIT_ACTION_PREFIX[query.group] : null,
    days: query.days,
    limit: PAGE_SIZE,
    offset: (query.page - 1) * PAGE_SIZE,
  });
  const readOnly = session.role !== "owner";
  const csvHref = `/admin/dnevnik/csv${auditQueryString({ ...query, page: 1 })}`;
  const head = (
    <PageHead
      title={t.title}
      lead={t.lead}
      readOnly={readOnly}
      actions={
        <a className="btn btn-o" href={csvHref} download>
          <AdminIcon name="download" />
          {t.csv}
        </a>
      }
    />
  );
  if (!result.data) {
    return (
      <>
        {head}
        <LoadError />
      </>
    );
  }
  const { total, rows, actors } = result.data;
  const from = total === 0 ? 0 : (query.page - 1) * PAGE_SIZE + 1;
  const to = Math.min(total, query.page * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const now = new Date();

  return (
    <>
      {head}
      {total > AUDIT_CSV_MAX_ROWS ? (
        <p className="callout w mb16" role="status">{t.csvLimit(fmt(AUDIT_CSV_MAX_ROWS), fmt(total))}</p>
      ) : null}
      <section className="card">
        <form className="filters" method="get" action="/admin/dnevnik" role="search">
          <div className="search">
            <AdminIcon name="search" />
            <input className="input" name="q" defaultValue={query.q} placeholder={t.search} aria-label="Pretraga dnevnika" maxLength={100} />
          </div>
          <select className="select" name="actor" aria-label="Admin" defaultValue={query.actor ?? ""}>
            <option value="">{t.allAdmins}</option>
            {actors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <select className="select" name="action" aria-label="Vrsta akcije" defaultValue={query.group ?? ""}>
            <option value="">{t.allActions}</option>
            {Object.entries(t.actionGroups).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <select className="select" name="days" aria-label="Period" defaultValue={String(query.days)}>
            {AUDIT_PERIODS.map((d) => (
              <option key={d} value={d}>
                {t.periods[d]}
              </option>
            ))}
          </select>
          <button type="submit" className="btn btn-o">
            {srAdmin.korisnici.filter}
          </button>
        </form>
        <div style={{ overflowX: "auto" }}>
          <table className="tbl">
            <thead>
              <tr>
                {t.headers.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="dim">
                    {t.empty}
                  </td>
                </tr>
              ) : (
                rows.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <div className="u">
                        <span className="avatar">{l.actor_id ? initials(l.actor) : "S"}</span>
                        <span>
                          <b>{l.actor_id ? l.actor : t.system}</b>
                          <small>{isAdminRole(l.actor_role) ? ADMIN_ROLE_LABEL[l.actor_role] : t.system}</small>
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className={`act-t ${l.dangerous ? "danger" : ""}`}>
                        <AdminIcon name={actionIcon(l.action)} />
                        {l.summary}
                      </span>
                    </td>
                    <td className="sm" style={{ whiteSpace: "nowrap" }}>
                      {formatRelativeDay(l.at, now)}
                    </td>
                    <td className="reason">{l.reason}</td>
                    <td className="mono">{l.ip ?? "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="pager">
          <span>{srAdmin.korisnici.pager(from, to, fmt(total))}</span>
          <span className="pg">
            {query.page > 1 ? (
              <Link
                href={`/admin/dnevnik${auditQueryString(query, { page: query.page - 1 })}`}
                aria-label={srAdmin.korisnici.prev}
                style={{ transform: "rotate(180deg)" }}
              >
                <AdminIcon name="chevronR" />
              </Link>
            ) : null}
            <Link aria-current="page" href={`/admin/dnevnik${auditQueryString(query)}`}>
              {query.page}
            </Link>
            {query.page < pages ? (
              <Link href={`/admin/dnevnik${auditQueryString(query, { page: query.page + 1 })}`} aria-label={srAdmin.korisnici.next}>
                <AdminIcon name="chevronR" />
              </Link>
            ) : null}
          </span>
        </div>
      </section>
    </>
  );
}
