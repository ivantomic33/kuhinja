import Link from "next/link";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { DeniedCard, LoadError, PageHead, fmt } from "@/components/admin/ui";
import { formatAgo, formatNumericDate } from "@/lib/admin/format";
import { loadLoginActivity, loadStats, type LoginActivity, type StatsData } from "@/lib/admin/loaders";
import { adminPage } from "@/lib/admin/page";
import { ADMIN_ROLE_LABEL, isAdminRole, roleAtLeast } from "@/lib/admin/roles";
import { STATS_PERIODS, churnRate, formatShare, ratio, statsDays } from "@/lib/admin/stats-filters";
import { srAdmin } from "@/lib/i18n/sr-admin";

const t = srAdmin.statistika;
const COLORS = { reg: "#3f3f46", paid: "#ff6b35", canceled: "#f87171" };
const MONTHS = ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "avg", "sep", "okt", "nov", "dec"];

function monthLabel(key: string) {
  const [y, m] = key.split("-");
  return `${MONTHS[Number(m) - 1] ?? m} ${y.slice(2)}`;
}

function MonthlyChart({ rows }: { rows: StatsData["monthly"] }) {
  const W = 820;
  const H = 220;
  const pl = 34;
  const pr = 12;
  const pt = 12;
  const pb = 28;
  const iw = W - pl - pr;
  const ih = H - pt - pb;
  const n = Math.max(rows.length, 1);
  const max = Math.max(3, ...rows.flatMap((r) => [r.registrations, r.new_paid, r.canceled]));
  const top = Math.ceil(max / 3) * 3;
  const y = (v: number) => pt + ih - (v / top) * ih;
  const bw = iw / n;
  const w = (bw * 0.7) / 3;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.monthlyAria}>
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <line x1={pl} x2={W - pr} y1={y((top * i) / 3)} y2={y((top * i) / 3)} stroke="#27272a" />
          <text x={pl - 8} y={y((top * i) / 3) + 4} textAnchor="end">
            {Math.round((top * i) / 3)}
          </text>
        </g>
      ))}
      {rows.map((r, i) => {
        const x0 = pl + bw * i + bw * 0.15;
        const bars = [
          [r.registrations, COLORS.reg],
          [r.new_paid, COLORS.paid],
          [r.canceled, COLORS.canceled],
        ] as const;
        return (
          <g key={r.month}>
            {bars.map(([v, color], j) => (
              <rect key={j} x={x0 + w * j} y={y(v)} width={Math.max(w - 2, 1)} height={pt + ih - y(v)} rx={2} fill={color} />
            ))}
            <text x={pl + bw * i + bw / 2} y={H - 8} textAnchor="middle">
              {monthLabel(r.month)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function LoginChart({ series }: { series: LoginActivity["series"] }) {
  const W = 820;
  const H = 180;
  const pl = 34;
  const pr = 12;
  const pt = 12;
  const pb = 26;
  const iw = W - pl - pr;
  const ih = H - pt - pb;
  const n = Math.max(series.length, 1);
  const max = Math.max(3, ...series.map((r) => r.logins));
  const top = Math.ceil(max / 3) * 3;
  const y = (v: number) => pt + ih - (v / top) * ih;
  const bw = iw / n;
  const step = Math.max(1, Math.ceil(n / 10));
  const line = series.map((r, i) => `${i ? "L" : "M"}${(pl + bw * i + bw / 2).toFixed(1)},${y(r.users).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Dnevne prijave i aktivni korisnici">
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <line x1={pl} x2={W - pr} y1={y((top * i) / 3)} y2={y((top * i) / 3)} stroke="#27272a" />
          <text x={pl - 8} y={y((top * i) / 3) + 4} textAnchor="end">
            {Math.round((top * i) / 3)}
          </text>
        </g>
      ))}
      {series.map((r, i) => (
        <g key={r.day}>
          <rect x={pl + bw * i + bw * 0.15} y={y(r.logins)} width={Math.max(bw * 0.7, 1)} height={pt + ih - y(r.logins)} rx={2} fill={COLORS.reg}>
            <title>{`${r.day}: ${r.logins} prijava, ${r.users} korisnika`}</title>
          </rect>
          {i % step === 0 ? (
            <text x={pl + bw * i + bw / 2} y={H - 8} textAnchor="middle">
              {`${Number(r.day.slice(8, 10))}.${Number(r.day.slice(5, 7))}.`}
            </text>
          ) : null}
        </g>
      ))}
      {series.length > 1 ? <path d={line} fill="none" stroke={COLORS.paid} strokeWidth={2} /> : null}
    </svg>
  );
}

function Kpi({ label, value, hint, className = "c3" }: { label: string; value: React.ReactNode; hint?: React.ReactNode; className?: string }) {
  return (
    <div className={`card kpi ${className}`}>
      <p className="l">{label}</p>
      <p className="v">{value}</p>
      {hint ? <p className="h">{hint}</p> : null}
    </div>
  );
}

function Row({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <tr>
      <td>{label}</td>
      <td className="num">
        <b>{value}</b>
      </td>
      <td className="num dim xs">{hint ?? ""}</td>
    </tr>
  );
}

export default async function AdminStatsPage({ searchParams }: { searchParams: Promise<{ period?: string | string[] }> }) {
  const { session, allowed, title } = await adminPage("statistika");
  if (!allowed) return <DeniedCard role={session.role} page="statistika" pageTitle={title} />;
  const days = statsDays((await searchParams).period);
  const readOnly = session.role === "reader";
  const loginDays = days === 365 ? 90 : days;
  const [result, logins] = await Promise.all([loadStats(session, days), loadLoginActivity(session, loginDays)]);
  const la = logins.data;
  if (!result.data) {
    return (
      <>
        <PageHead title={t.title} lead="" readOnly={readOnly} />
        <LoadError />
      </>
    );
  }
  const d = result.data;
  const now = new Date(d.now);
  const canUsers = roleAtLeast(session.role, "support");
  const au = d.active_users;
  const f = d.funnel;
  const b = d.billing;
  const churn = churnRate(b.canceled, b.active_at_start);
  const net = b.new_paid - b.canceled;
  const funnelSteps = ["registered", "confirmed", "with_venue", "with_recipe", "paying"] as const;
  const usageKeys = ["venues", "recipes", "ingredients", "purchase_orders", "waste_entries", "pos_imports", "members"] as const;
  const auditGroups = Object.entries(d.audit_groups ?? {}).sort((a, z) => z[1] - a[1]);
  const groupLabels = srAdmin.dnevnik.actionGroups as Record<string, string>;

  return (
    <>
      <PageHead title={t.title} lead={t.lead(days)} readOnly={readOnly} />
      <nav className="filters card mb16" aria-label={t.period} style={{ borderBottom: 0 }}>
        {STATS_PERIODS.map((p) => (
          <Link
            key={p}
            href={p === 30 ? "/admin/statistika" : `/admin/statistika?period=${p}`}
            className={p === days ? "btn btn-primary" : "btn btn-o"}
            aria-current={p === days ? "true" : undefined}
            prefetch={false}
            scroll={false}
          >
            {t.periods[p]}
          </Link>
        ))}
      </nav>

      <div className="grid mb16">
        <Kpi label={`${t.activeUsers} · ${t.dau}`} value={fmt(au.d1)} hint={t.activeOf(fmt(au.total))} />
        <Kpi label={`${t.activeUsers} · ${t.wau}`} value={fmt(au.d7)} hint={formatShare(ratio(au.d7, au.total))} />
        <Kpi
          label={`${t.activeUsers} · ${t.mau}`}
          value={fmt(au.d30)}
          hint={t.stickiness(formatShare(ratio(au.d1, au.d30)))}
        />
        <Kpi
          label={t.activeVenues}
          value={fmt(d.active_venues.d7)}
          hint={t.activeVenuesSub(fmt(d.active_venues.d7), fmt(d.active_venues.d30), fmt(d.active_venues.total))}
        />
      </div>
      {au.never > 0 ? (
        <p className="xs dim" style={{ margin: "-8px 0 16px" }}>
          {t.neverSignedIn(fmt(au.never))}
        </p>
      ) : null}

      <div className="grid mb16">
        <section className="card c6">
          <div className="sec-h">
            <h2>{t.funnel}</h2>
            <span className="count">{fmt(f.registered)}</span>
          </div>
          <div className="dist">
            <p className="xs dim" style={{ marginBottom: 12 }}>{t.funnelNote}</p>
            {funnelSteps.map((key) => {
              const value = f[key];
              const share = ratio(value, f.registered);
              return (
                <div key={key} style={{ marginBottom: 10 }}>
                  <div className="sm" style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                    <span>{t.funnelSteps[key]}</span>
                    <span>
                      <b>{fmt(value)}</b> <span className="dim xs">{formatShare(share)}</span>
                    </span>
                  </div>
                  <div className="bar">
                    <span style={{ width: `${(share ?? 0) * 100}%`, background: key === "paying" ? COLORS.paid : "#8b5cf6" }} />
                  </div>
                </div>
              );
            })}
            <p className="xs dim" style={{ marginTop: 10 }}>
              {t.funnelActive(fmt(f.active_7d), formatShare(ratio(f.active_7d, f.registered)))}
            </p>
          </div>
        </section>

        <section className="card c6">
          <div className="sec-h">
            <h2>{t.billing}</h2>
            <span className="count">{t.periods[days]}</span>
          </div>
          <div className="dist">
            <table>
              <tbody>
                <Row label={t.newPaid} value={fmt(b.new_paid)} />
                <Row label={t.canceled} value={fmt(b.canceled)} />
                <Row
                  label={t.netGrowth}
                  value={<span className={net >= 0 ? "up" : "dn"}>{`${net > 0 ? "+" : ""}${fmt(net)}`}</span>}
                />
                <Row label={t.churn} value={formatShare(churn)} hint={`${fmt(b.canceled)} / ${fmt(b.active_at_start)}`} />
                <Row label={t.paying} value={fmt(b.paying)} />
                <Row label={t.trialing} value={fmt(b.trialing)} />
                <Row label={t.cancelScheduled} value={fmt(b.cancel_scheduled)} />
                <Row label={t.pastDue} value={fmt(b.past_due)} />
                <Row label={t.manualGranted} value={fmt(b.manual_granted)} />
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="card mb16">
        <div className="sec-h">
          <h2>{t.monthly}</h2>
        </div>
        {d.monthly.length ? (
          <>
            <div className="chart">
              <MonthlyChart rows={d.monthly} />
            </div>
            <div className="legend">
              <span><i style={{ background: COLORS.reg }} />{t.legendRegistrations}</span>
              <span><i style={{ background: COLORS.paid }} />{t.legendPaid}</span>
              <span><i style={{ background: COLORS.canceled }} />{t.legendCanceled}</span>
            </div>
            <details style={{ padding: "0 20px 16px" }}>
              <summary>{t.monthHeaders[0]}</summary>
              <div style={{ overflowX: "auto" }}>
                <table className="tbl sm">
                  <thead>
                    <tr>
                      {t.monthHeaders.map((h, i) => (
                        <th key={h} scope="col" className={i ? "num" : undefined}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {d.monthly.map((r) => (
                      <tr key={r.month}>
                        <td>{monthLabel(r.month)}</td>
                        <td className="num">{fmt(r.registrations)}</td>
                        <td className="num">{fmt(r.new_paid)}</td>
                        <td className="num">{fmt(r.canceled)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        ) : (
          <p className="dist dim">{t.noData}</p>
        )}
      </section>

      {la ? (
        <section className="card mb16">
          <div className="sec-h">
            <h2>Prijave po danu</h2>
            <span className="count">
              {fmt(la.logins)} prijava · {fmt(la.unique_users)} korisnika · {la.days} d
            </span>
          </div>
          {la.series.length && la.logins > 0 ? (
            <>
              <div className="chart">
                <LoginChart series={la.series} />
              </div>
              <div className="legend">
                <span><i style={{ background: COLORS.reg }} />Prijave</span>
                <span><i style={{ background: COLORS.paid }} />Različiti korisnici</span>
                {la.tracking_since ? <span className="dim">Beleži se od {formatNumericDate(la.tracking_since)}</span> : null}
              </div>
            </>
          ) : (
            <p className="dist dim sm">Još nema zabeleženih prijava. Istorija se puni od trenutka kad se primeni migracija.</p>
          )}
        </section>
      ) : null}

      <div className="grid mb16">
        <section className="card c6">
          <div className="sec-h">
            <h2>{t.usage}</h2>
          </div>
          <div className="dist">
            <table>
              <thead>
                <tr className="xs dim">
                  {t.usageHeaders.map((h, i) => (
                    <td key={h} className={i ? "num" : undefined}>{h}</td>
                  ))}
                </tr>
              </thead>
              <tbody>
                {usageKeys.map((key) => (
                  <Row key={key} label={t.usageRows[key]} value={fmt(d.usage[key].total)} hint={`+${fmt(d.usage[key].new)}`} />
                ))}
              </tbody>
            </table>
            <p className="xs dim" style={{ marginTop: 10 }}>
              {d.usage.avg_team !== null ? t.avgTeam(String(d.usage.avg_team).replace(".", ",")) : null}
              {d.usage.venues_without_recipes > 0 ? ` · ${t.venuesWithoutRecipes(fmt(d.usage.venues_without_recipes))}` : null}
            </p>
          </div>
        </section>

        <section className="card c6">
          <div className="sec-h">
            <h2>{t.dormant}</h2>
            <span className="count">{fmt(d.dormant_paying.count)}</span>
          </div>
          {d.dormant_paying.count === 0 ? (
            <p className="dist dim sm">{t.dormantNone}</p>
          ) : d.dormant_paying.rows === null ? (
            <p className="dist dim sm">{t.dormantSub} {t.dormantReader}</p>
          ) : (
            <ul className="lst">
              {d.dormant_paying.rows.map((r) => (
                <li key={r.user_id}>
                  <span className="ic y">
                    <AdminIcon name="alert" />
                  </span>
                  <div className="t">
                    <b>{r.label ?? "—"}</b>
                    <small>{r.last_sign_in_at ? formatAgo(r.last_sign_in_at, now) : t.dormantNever}</small>
                  </div>
                  {canUsers ? (
                    <Link className="tlink" href={`/admin/korisnici?n=${r.user_id}`}>
                      <AdminIcon name="chevronR" />
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid mb16">
        <section className="card c6">
          <div className="sec-h">
            <h2>{t.support}</h2>
            {canUsers ? (
              <Link className="tlink" href="/admin/tiketi">
                {t.openTickets}
                <AdminIcon name="chevronR" />
              </Link>
            ) : null}
          </div>
          <div className="dist">
            <table>
              <tbody>
                <Row label={t.waitingSupport} value={fmt(d.support.waiting_support)} />
                <Row
                  label={t.stale24}
                  value={<span className={d.support.stale_24h > 0 ? "dn" : undefined}>{fmt(d.support.stale_24h)}</span>}
                />
                <Row label={t.waitingUser} value={fmt(d.support.waiting_user)} />
                <Row label={t.resolved} value={fmt(d.support.resolved)} />
                <Row label={t.createdPeriod} value={fmt(d.support.created)} />
                <Row
                  label={t.medianReply}
                  value={d.support.median_first_reply_h === null ? t.noData : t.hours(String(d.support.median_first_reply_h).replace(".", ","))}
                />
              </tbody>
            </table>
          </div>
        </section>

        {d.audit_groups ? (
          <section className="card c6">
            <div className="sec-h">
              <h2>{t.auditGroups}</h2>
              <Link className="tlink" href={`/admin/dnevnik?days=${days}`}>
                {t.openLog}
                <AdminIcon name="chevronR" />
              </Link>
            </div>
            {auditGroups.length === 0 ? (
              <p className="dist dim sm">{t.auditGroupsEmpty}</p>
            ) : (
              <div className="dist">
                <table>
                  <tbody>
                    {auditGroups.map(([group, n]) => (
                      <Row key={group} label={groupLabels[group] ?? group} value={fmt(n)} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : null}
      </div>

      {d.top_venues ? (
        <section className="card mb16">
          <div className="sec-h">
            <h2>{t.topVenues}</h2>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="tbl sm">
              <thead>
                <tr>
                  {t.topHeaders.map((h, i) => (
                    <th key={h} scope="col" className={i ? "num" : undefined}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {d.top_venues.map((v) => (
                  <tr key={`${v.owner_id}-${v.name}-${v.created_at}`}>
                    <td>
                      <Link href={`/admin/korisnici?n=${v.owner_id}`}>{v.name}</Link>
                    </td>
                    <td className="num">{fmt(v.recipes)}</td>
                    <td className="num">{fmt(v.ingredients)}</td>
                    <td className="num">{fmt(v.members)}</td>
                    <td className="num">{formatNumericDate(v.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {d.admin_activity ? (
        <section className="card mb16">
          <div className="sec-h">
            <h2>{t.adminActivity}</h2>
            <span className="count">{fmt(d.admin_activity.length)}</span>
          </div>
          {d.admin_activity.length === 0 ? (
            <p className="dist dim sm">{t.adminActivityEmpty}</p>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="tbl sm">
                <thead>
                  <tr>
                    {t.adminHeaders.map((h, i) => (
                      <th key={h} scope="col" className={i >= 2 && i <= 3 ? "num" : undefined}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {d.admin_activity.map((a) => (
                    <tr key={a.actor_id}>
                      <td>
                        <Link href={`/admin/dnevnik?actor=${a.actor_id}&days=${days}`}>{a.actor}</Link>
                      </td>
                      <td>{isAdminRole(a.role) ? ADMIN_ROLE_LABEL[a.role] : "—"}</td>
                      <td className="num">{fmt(a.actions)}</td>
                      <td className="num">{a.dangerous > 0 ? <span className="dn">{fmt(a.dangerous)}</span> : "0"}</td>
                      <td>{formatAgo(a.last_at, now)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}
    </>
  );
}
