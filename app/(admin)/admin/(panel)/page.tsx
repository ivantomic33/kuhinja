import Link from "next/link";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { DeniedCard, LoadError, PageHead, PLAN_META, actionIcon, fmt } from "@/components/admin/ui";
import { formatDayMonth, formatNumericDate, formatRelativeDay, formatTime } from "@/lib/admin/format";
import { intervalFromPriceId } from "@/lib/admin/interval";
import { loadOverview, type OverviewData } from "@/lib/admin/loaders";
import { PAID_PLAN_KEYS, percentChange, summarizeSubscriptions } from "@/lib/admin/mrr";
import { adminPage } from "@/lib/admin/page";
import { roleAtLeast } from "@/lib/admin/roles";
import { sr } from "@/lib/i18n/sr";

const t = sr.admin.pregled;

function Chart({ series }: { series: OverviewData["series"] }) {
  const W = 820;
  const H = 230;
  const pl = 30;
  const pr = 40;
  const pt = 12;
  const pb = 28;
  const iw = W - pl - pr;
  const ih = H - pt - pb;
  const n = Math.max(series.length, 1);
  const maxReg = Math.max(3, ...series.map((d) => d.registrations));
  const mr = Math.ceil(maxReg / 3) * 3;
  const acts = series.map((d) => d.active_venues);
  const minA = Math.min(...acts, 0);
  const maxA = Math.max(...acts, 3);
  const a0 = Math.max(0, Math.floor(minA * 0.9));
  const a1 = Math.max(a0 + 3, Math.ceil(maxA * 1.05));
  const y1 = (v: number) => pt + ih - (v / mr) * ih;
  const y2 = (v: number) => pt + ih - ((v - a0) / (a1 - a0)) * ih;
  const bw = iw / n;
  const w = bw * 0.58;
  const points = series.map((d, i) => [pl + bw * i + bw / 2, y2(d.active_venues)] as const);
  const last = points[points.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.chartAria}>
      {[0, 1, 2, 3].map((i) => {
        const y = y1((mr * i) / 3);
        return (
          <g key={i}>
            <line x1={pl} x2={W - pr} y1={y} y2={y} stroke="#27272a" />
            <text x={pl - 8} y={y + 4} textAnchor="end">
              {Math.round((mr * i) / 3)}
            </text>
            <text x={W - pr + 8} y={y + 4}>
              {Math.round(a0 + ((a1 - a0) * i) / 3)}
            </text>
          </g>
        );
      })}
      {series.map((d, i) => {
        const cx = pl + bw * i + bw / 2;
        return (
          <g key={d.day}>
            <rect x={cx - w / 2} y={y1(d.registrations)} width={w} height={pt + ih - y1(d.registrations)} rx={3} fill={i === n - 1 ? "#8b5cf6" : "#3f3f46"} />
            {i % 5 === 1 || i === n - 1 ? (
              <text x={cx} y={H - 8} textAnchor="middle">
                {formatDayMonth(`${d.day}T12:00:00Z`)}
              </text>
            ) : null}
          </g>
        );
      })}
      {points.length ? (
        <>
          <polyline points={points.map((p) => p.join(",")).join(" ")} fill="none" stroke="#ff6b35" strokeWidth={2} strokeLinejoin="round" />
          <circle cx={last[0]} cy={last[1]} r={4} fill="#ff6b35" />
        </>
      ) : null}
    </svg>
  );
}

function Lamp({ name, word, sub, good, soft }: { name: string; word: string; sub: string; good: boolean; soft?: boolean }) {
  return (
    <div className={`lamp ${good ? "" : soft ? "warn" : "bad"}`}>
      <i />
      <div>
        <b>{name}</b>
        <span>{word}</span>
        <small>{sub}</small>
      </div>
    </div>
  );
}

export default async function AdminOverviewPage() {
  const { session, allowed, title } = await adminPage("pregled");
  if (!allowed) return <DeniedCard role={session.role} page="pregled" pageTitle={title} />;
  const result = await loadOverview(session);
  const readOnly = session.role === "reader";
  if (!result.data) {
    return (
      <>
        <PageHead title={t.title} lead="" readOnly={readOnly} />
        <LoadError />
      </>
    );
  }
  const d = result.data;
  const s = d.settings;
  const isOwner = session.role === "owner";
  const canUsers = roleAtLeast(session.role, "support");
  const now = new Date(d.now);
  const signupOff = d.last_changes?.["settings.signup_off"];
  const confirmationResume = s.email_confirmation_resume_at;

  const abnormal: React.ReactNode[] = [];
  if (!s.login_enabled)
    abnormal.push(
      <>
        <b>{t.stripLogin[0]}</b>
        {t.stripLogin[1]}
      </>,
    );
  if (!s.signup_enabled)
    abnormal.push(
      <>
        <b>{t.stripSignup}</b>
        {signupOff ? t.stripSignupBy(formatRelativeDay(signupOff.at, now), signupOff.by, signupOff.reason) : "."}
      </>,
    );
  if (!s.email_confirmation_required)
    abnormal.push(
      <>
        <b>{t.stripConfirmation[0] as string}</b>
        {confirmationResume ? (t.stripConfirmation[1] as (a: string, b: string) => string)(formatNumericDate(confirmationResume), formatTime(confirmationResume)) : "."}
      </>,
    );
  if (s.maintenance.enabled)
    abnormal.push(
      <>
        <b>{t.stripMaintenance[0]}</b>
        {t.stripMaintenance[1]}
      </>,
    );

  const summary = summarizeSubscriptions(d.subscriptions, d.plan_mix.manual, intervalFromPriceId);
  const base = summarizeSubscriptions(d.subscriptions_base.rows, {}, intervalFromPriceId);
  const mrrChange = percentChange(summary.mrr, base.mrr);
  const paidTotal = PAID_PLAN_KEYS.reduce((sum, k) => sum + Number(d.plan_mix.paddle[k] ?? 0) + Number(d.plan_mix.manual[k] ?? 0), 0);
  const manualTotal = PAID_PLAN_KEYS.reduce((sum, k) => sum + Number(d.plan_mix.manual[k] ?? 0), 0);
  const freeCount = Math.max(0, d.kpis.total_users - paidTotal);
  const avg = Math.round(d.kpis.new_30d / 30);
  const a = d.attention;
  const attentionCount = [a.manual_expired, a.failed_payments, a.unconfirmed_48h].filter((v) => v > 0).length;
  const failedDays = a.failed_oldest_at ? Math.max(1, Math.floor((now.getTime() - Date.parse(a.failed_oldest_at)) / 86_400_000)) : 0;

  return (
    <>
      <PageHead title={t.title} lead={t.lead(formatNumericDate(now), formatTime(now))} readOnly={readOnly} />
      {abnormal.length ? (
        <div className="wstrip" role="alert">
          <AdminIcon name="alert" className="ico-5" />
          <div>
            <b>{abnormal.length === 1 ? t.stripOne : t.stripMany(abnormal.length)}</b>
            <ul>
              {abnormal.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>
          {isOwner ? (
            <Link className="btn btn-o go" href="/admin/pristup">
              {t.openAccess}
            </Link>
          ) : null}
        </div>
      ) : null}
      <div className="lamps mb16">
        <Lamp name={t.lamps.login} good={s.login_enabled} word={s.login_enabled ? t.on : t.off} sub={s.login_enabled ? t.subs.loginOn : t.subs.loginOff} />
        <Lamp
          name={t.lamps.signup}
          good={s.signup_enabled}
          word={s.signup_enabled ? t.on : t.off}
          sub={s.signup_enabled ? t.subs.signupOn : signupOff ? t.subs.signupOffSince(formatRelativeDay(signupOff.at, now)) : t.subs.signupOff}
        />
        <Lamp
          name={t.lamps.confirmation}
          good={s.email_confirmation_required}
          soft
          word={s.email_confirmation_required ? t.on : t.tmpOff}
          sub={
            s.email_confirmation_required
              ? t.subs.confirmationOn
              : confirmationResume
                ? t.subs.confirmationBack(formatDayMonth(confirmationResume), formatTime(confirmationResume))
                : ""
          }
        />
        <Lamp
          name={t.lamps.maintenance}
          good={!s.maintenance.enabled}
          word={s.maintenance.enabled ? t.mOn : t.mOff}
          sub={s.maintenance.enabled ? t.subs.maintenanceOn : t.subs.maintenanceOff}
        />
      </div>
      {isOwner ? null : (
        <p className="xs dim" style={{ margin: "-8px 0 16px", display: "flex", gap: 6, alignItems: "center" }}>
          <AdminIcon name="lock" />
          {t.switchesLocked}
        </p>
      )}
      <div className="grid mb16">
        <div className="card kpi c3">
          <p className="l">{t.kpiUsers}</p>
          <p className="v">{fmt(d.kpis.total_users)}</p>
          <p className="h">
            <span className="up">{t.kpiUsersDelta(fmt(d.kpis.new_30d))}</span>
            {t.kpiUsersDeltaSuffix}
          </p>
        </div>
        <div className="card kpi c3">
          <p className="l">{t.kpiNew}</p>
          <p className="v">
            {fmt(d.kpis.new_today)} <small>· {fmt(d.kpis.new_7d)}</small>
          </p>
          <p className="h">{s.signup_enabled ? t.kpiNewAvg(fmt(avg)) : <span className="dn">{t.kpiNewClosed}</span>}</p>
        </div>
        <div className="card kpi c3">
          <p className="l">{t.kpiActive}</p>
          <p className="v">{fmt(d.kpis.active_venues_7d)}</p>
          <p className="h">{t.kpiActiveOf(fmt(d.kpis.venues_total))}</p>
        </div>
        <div className="card kpi mrr c3">
          <p className="l">{t.kpiMrr}</p>
          <p className="v">
            {fmt(summary.mrr)} <small>{t.din}</small>
          </p>
          <p className="h">
            {mrrChange !== null ? (
              <>
                <span className={mrrChange >= 0 ? "up" : "dn"}>
                  {mrrChange >= 0 ? "+" : ""}
                  {mrrChange.toLocaleString("de-DE", { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%
                </span>
                {t.mrrVs(formatNumericDate(d.subscriptions_base.at))}
              </>
            ) : (
              sr.admin.paketi.mrrNote
            )}
          </p>
        </div>
      </div>
      <div className="grid mb16">
        <section className="card c8">
          <div className="sec-h">
            <h2>{t.chartTitle}</h2>
            <span className="dim sm" style={{ whiteSpace: "nowrap" }}>
              {t.chartRange}
            </span>
          </div>
          <div className="chart">
            <Chart series={d.series ?? []} />
          </div>
          <div className="legend">
            <span>
              <i style={{ background: "#3f3f46" }} />
              {t.legendBars}
            </span>
            <span>
              <i style={{ background: "#ff6b35", height: 3, borderRadius: 2 }} />
              {t.legendLine}
            </span>
          </div>
        </section>
        <section className="card c4">
          <div className="sec-h">
            <h2>{t.planMix}</h2>
            <span className="count">{fmt(paidTotal)}</span>
          </div>
          <div className="dist">
            <div className="bar">
              {PAID_PLAN_KEYS.map((k) => {
                const count = Number(d.plan_mix.paddle[k] ?? 0) + Number(d.plan_mix.manual[k] ?? 0);
                return <span key={k} style={{ width: `${paidTotal ? (count / paidTotal) * 100 : 0}%`, background: PLAN_META[k].color }} />;
              })}
            </div>
            <table>
              <tbody>
                {PAID_PLAN_KEYS.map((k) => (
                  <tr key={k}>
                    <td>
                      <span className="sw" style={{ background: PLAN_META[k].color }} />
                      {PLAN_META[k].label}
                    </td>
                    <td className="num">
                      <b>{fmt(Number(d.plan_mix.paddle[k] ?? 0) + Number(d.plan_mix.manual[k] ?? 0))}</b>
                    </td>
                    <td className="num dim xs">{t.manualN(Number(d.plan_mix.manual[k] ?? 0))}</td>
                  </tr>
                ))}
                <tr>
                  <td className="dim">
                    <span className="sw" style={{ background: "#52525b" }} />
                    Free
                  </td>
                  <td className="num dim">{fmt(freeCount)}</td>
                  <td className="num dim xs">{t.free}</td>
                </tr>
              </tbody>
            </table>
            <p className="xs dim" style={{ marginTop: 10 }}>
              {t.manualFoot[0]}
              <b style={{ color: "var(--adm-ink)" }}>{fmt(manualTotal)}</b>
              {t.manualFoot[1]}
            </p>
          </div>
        </section>
      </div>
      <div className="grid">
        <section className={`card ${readOnly ? "c12" : "c6"}`}>
          <div className="sec-h">
            <h2>{t.attention}</h2>
            <span className="count">{attentionCount}</span>
          </div>
          <ul className="lst">
            <li>
              <span className="ic y">
                <AdminIcon name="crown" />
              </span>
              <div className="t">
                <b>{t.expiredManual}</b>
                <small>
                  {readOnly
                    ? t.expiredReader
                    : a.manual_expired_example
                      ? t.expiredExample(a.manual_expired_example.label ?? "—", formatDayMonth(a.manual_expired_example.ended_at))
                      : t.expiredGeneric}
                  {a.manual_expiring_7d ? ` · ${t.expiring7(a.manual_expiring_7d)}` : ""}
                </small>
              </div>
              <span className="n">{fmt(a.manual_expired)}</span>
              {canUsers ? (
                <Link className="tlink" href="/admin/korisnici?status=manual_expired">
                  <span className="hide-s">{t.review}</span>
                  <AdminIcon name="chevronR" />
                </Link>
              ) : null}
            </li>
            <li>
              <span className="ic r">
                <AdminIcon name="card" />
              </span>
              <div className="t">
                <b>{t.failed}</b>
                <small>{a.failed_payments ? t.failedSub(failedDays) : t.failedNone}</small>
              </div>
              <span className="n">{fmt(a.failed_payments)}</span>
              {canUsers ? (
                <Link className="tlink" href="/admin/paketi">
                  <span className="hide-s">{t.review}</span>
                  <AdminIcon name="chevronR" />
                </Link>
              ) : null}
            </li>
            <li>
              <span className="ic">
                <AdminIcon name="mail" />
              </span>
              <div className="t">
                <b>{t.unconfirmed}</b>
                <small>{t.unconfirmedSub}</small>
              </div>
              <span className="n">{fmt(a.unconfirmed_48h)}</span>
              {canUsers ? (
                <Link className="tlink" href="/admin/korisnici?status=unconfirmed">
                  <span className="hide-s">{t.review}</span>
                  <AdminIcon name="chevronR" />
                </Link>
              ) : null}
            </li>
          </ul>
        </section>
        {readOnly ? null : (
          <section className="card c6">
            <div className="sec-h">
              <h2>{t.recent}</h2>
              <Link className="tlink" href="/admin/dnevnik">
                {t.fullLog}
                <AdminIcon name="chevronR" />
              </Link>
            </div>
            <ul className="lst">
              {(d.recent_actions ?? []).length === 0 ? (
                <li>
                  <div className="t">
                    <small>{t.recentEmpty}</small>
                  </div>
                </li>
              ) : (
                (d.recent_actions ?? []).slice(0, 4).map((l) => (
                  <li key={l.id}>
                    <span className={`ic ${l.dangerous ? "r" : ""}`}>
                      <AdminIcon name={actionIcon(l.action)} />
                    </span>
                    <div className="t">
                      <b>{l.summary}</b>
                      <small>
                        {l.actor} · {formatRelativeDay(l.at, now)}
                      </small>
                    </div>
                  </li>
                ))
              )}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
