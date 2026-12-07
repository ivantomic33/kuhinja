import { DeniedCard, LoadError, PageHead, PLAN_META, fmt, planLabel } from "@/components/admin/ui";
import { formatDayMonth, formatNumericDate } from "@/lib/admin/format";
import { intervalFromPriceId } from "@/lib/admin/interval";
import { loadPaketi } from "@/lib/admin/loaders";
import { normalizePlanKey, summarizeSubscriptions } from "@/lib/admin/mrr";
import { yearlyListPrice } from "@/lib/billing/list-prices";
import { adminPage } from "@/lib/admin/page";
import { srAdmin } from "@/lib/i18n/sr-admin";

const t = srAdmin.paketi;

export default async function AdminPlansPage() {
  const { session, allowed, title } = await adminPage("paketi");
  if (!allowed) return <DeniedCard role={session.role} page="paketi" pageTitle={title} />;
  const readOnly = session.role !== "owner";
  const result = await loadPaketi(session);
  if (!result.data) {
    return (
      <>
        <PageHead title={t.title} lead={t.lead} readOnly={readOnly} />
        <LoadError />
      </>
    );
  }
  const d = result.data;
  const summary = summarizeSubscriptions(d.subscriptions, d.manual, intervalFromPriceId);
  const freeCount = Math.max(0, d.total_users - summary.paid - summary.manual);
  const share = d.total_users ? (d.paid_accounts / d.total_users) * 100 : 0;
  // Readers get aggregates only (round-2 decision): failed/expiring lists come back null.
  const failed = d.failed ?? null;
  const expiring = d.expiring ?? null;
  const now = Date.now();

  function amountOf(plan: string, priceId: string | null) {
    const key = normalizePlanKey(plan);
    if (key === "free") return 0;
    return intervalFromPriceId(priceId) === "yearly" ? yearlyListPrice(key) : PLAN_META[key].price;
  }

  return (
    <>
      <PageHead title={t.title} lead={t.lead} readOnly={readOnly} />
      <div className="grid mb16">
        <div className="card kpi mrr c3">
          <p className="l">{srAdmin.pregled.kpiMrr}</p>
          <p className="v">
            {fmt(summary.mrr)} <small>din</small>
          </p>
          <p className="h">{t.mrrNote}</p>
        </div>
        <div className="card kpi c3">
          <p className="l">{t.paid}</p>
          <p className="v">{fmt(d.paid_accounts)}</p>
          <p className="h">{t.paidShare(share.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }))}</p>
        </div>
        <div className="card kpi c3">
          <p className="l">{t.manual}</p>
          <p className="v" style={{ color: "var(--adm-ink)" }}>
            {fmt(summary.manual)}
          </p>
          <p className="h">{t.manualExpiring(d.manual_expiring_14d)}</p>
        </div>
        <div className="card kpi c3">
          <p className="l">{t.failed}</p>
          <p className="v" style={{ color: "var(--danger-text)" }}>
            {fmt(summary.failedCount)}
          </p>
          <p className="h">{t.failedPending(fmt(summary.failedAmount))}</p>
        </div>
      </div>
      <section className="card mb16">
        <div className="sec-h">
          <h2>{t.byPlan}</h2>
          <span className="dim sm">{t.freeCount(fmt(freeCount))}</span>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="tbl">
            <thead>
              <tr>
                {t.headers.map((h, i) => (
                  <th key={h} className={i === 0 ? undefined : "num"}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {summary.rows.map((row) => (
                <tr key={row.plan}>
                  <td>
                    <span className="sw" style={{ background: PLAN_META[row.plan].color }} />
                    <b>{PLAN_META[row.plan].label}</b>
                  </td>
                  <td className="num">
                    {fmt(PLAN_META[row.plan].price)} <span className="unit">{t.perMonth}</span>
                  </td>
                  <td className="num">{fmt(row.monthly)}</td>
                  <td className="num">{fmt(row.yearly)}</td>
                  <td className="num" style={{ color: "var(--adm-ink)" }}>
                    {fmt(row.manual)}
                  </td>
                  <td className="num">
                    <b>{fmt(row.total)}</b>
                  </td>
                  <td className="num">
                    {fmt(row.mrr)} <span className="unit">din</span>
                  </td>
                </tr>
              ))}
              <tr>
                <td>
                  <b>{t.total}</b>
                </td>
                <td />
                <td />
                <td />
                <td className="num" style={{ color: "var(--adm-ink)" }}>
                  <b>{fmt(summary.manual)}</b>
                </td>
                <td className="num">
                  <b>{fmt(summary.paid + summary.manual)}</b>
                </td>
                <td className="num">
                  <b>{fmt(summary.mrr)}</b> <span className="unit">din</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="xs dim" style={{ padding: "8px 20px 14px" }}>
          {t.amountNote}
        </p>
      </section>
      {failed && expiring ? (
        <div className="grid">
          <section className="card c6">
            <div className="sec-h">
              <h2>{t.failedTable}</h2>
              <span className="count">{fmt(d.failed_rows)}</span>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table className="tbl sm">
                <thead>
                  <tr>
                    {t.failedHeaders.map((h, i) => (
                      <th key={h} className={i === 2 ? "num" : undefined}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {failed.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="dim">
                        {t.failedEmpty}
                      </td>
                    </tr>
                  ) : (
                    failed.map((f) => (
                      <tr key={f.user_id}>
                        <td>{f.label ?? "—"}</td>
                        <td>{planLabel(f.plan)}</td>
                        <td className="num">{fmt(amountOf(f.plan, f.price_id))} din</td>
                        <td>{formatNumericDate(f.since)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
          <section className="card c6">
            <div className="sec-h">
              <h2>{t.expiringTable}</h2>
              <span className="dim sm">{t.next60}</span>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table className="tbl sm">
                <thead>
                  <tr>
                    {t.expiringHeaders.map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {expiring.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="dim">
                        {t.expiringEmpty}
                      </td>
                    </tr>
                  ) : (
                    expiring.map((e) => (
                      <tr key={`${e.user_id}-${e.ends_at}`}>
                        <td>{e.label ?? "—"}</td>
                        <td>{planLabel(e.plan)}</td>
                        <td>
                          {Date.parse(e.ends_at) <= now ? (
                            <span className="badge badge-warning">{t.expiredOn(formatDayMonth(e.ends_at))}</span>
                          ) : (
                            formatNumericDate(e.ends_at)
                          )}
                        </td>
                        <td>{e.granted_by}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
