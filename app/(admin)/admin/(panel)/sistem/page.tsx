import Link from "next/link";
import { PaddleFailureActions } from "@/components/admin/PaddleFailureActions";
import { DeniedCard, LoadError, PageHead, fmt } from "@/components/admin/ui";
import { ALERT_KIND_LABEL, alertChannels } from "@/lib/admin/alert-format";
import { formatAgo, formatDateTime, formatDayMonth } from "@/lib/admin/format";
import { PADDLE_FAILURE_REASON, PADDLE_RESOLUTION_LABEL } from "@/lib/admin/insight-filters";
import { loadPaddleFailures, loadSystemHealth, type PaddleFailures, type SystemHealth } from "@/lib/admin/loaders";
import { roleAtLeast } from "@/lib/admin/roles";
import { adminPage } from "@/lib/admin/page";
import { healthLevel, type HealthLevel } from "@/lib/admin/overview-filters";
import { Tooltip } from "@/components/ui/Tooltip";

export const dynamic = "force-dynamic";

const BUCKET_LABEL: Record<string, string> = {
  "login:ip": "Prijava · po IP adresi",
  "login:email": "Prijava · po emailu",
  "register:ip": "Registracija · po IP adresi",
  "register:email": "Registracija · po emailu",
  "forgot:ip": "Zaboravljena lozinka · po IP",
  "forgot:email": "Zaboravljena lozinka · po emailu",
  "paddle_sync:user": "Paddle sinhronizacija",
};

const LEVEL_BADGE: Record<HealthLevel, { cls: string; label: string }> = {
  ok: { cls: "badge-success", label: "U redu" },
  warn: { cls: "badge-warning", label: "Proveri" },
  bad: { cls: "badge-danger", label: "Problem" },
  unknown: { cls: "", label: "Nema podataka" },
};

function Status({ level }: { level: HealthLevel }) {
  const b = LEVEL_BADGE[level];
  return <span className={`badge ${b.cls}`}>{b.label}</span>;
}

function When({ at, now }: { at: string | null; now: Date }) {
  if (!at) return <span className="dim">nikad</span>;
  return <Tooltip content={formatDateTime(at)}><time dateTime={at} tabIndex={0}>{formatAgo(at, now)}</time></Tooltip>;
}

function Kv({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="kv">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function DigestBars({ days }: { days: SystemHealth["cron"]["digest_days"] }) {
  const max = Math.max(1, ...days.map((d) => d.runs));
  return (
    <ul className="sys-bars" aria-label="Digest slanja po danu">
      {days.map((d) => (
        <li key={d.day}>
          <span className="xs dim">{formatDayMonth(d.day)}</span>
          <span className="sys-bar"><i style={{ width: `${(d.runs / max) * 100}%` }} /></span>
          <b className="xs">{fmt(d.runs)}</b>
        </li>
      ))}
    </ul>
  );
}

export default async function AdminSystemPage() {
  const { session, allowed, title } = await adminPage("sistem");
  if (!allowed) return <DeniedCard role={session.role} page="sistem" pageTitle={title} />;
  const readOnly = session.role === "reader";
  const canFix = roleAtLeast(session.role, "support");
  const [result, failures] = await Promise.all([loadSystemHealth(session), canFix ? loadPaddleFailures(session) : Promise.resolve(null)]);
  if (!result.data) {
    return (
      <>
        <PageHead title={title} lead="" readOnly={readOnly} />
        <LoadError />
      </>
    );
  }
  const h = result.data;
  const now = new Date(h.now);
  const channels = alertChannels(process.env);
  const cronConfigured = Boolean(process.env.CRON_SECRET?.trim());

  const billingLevel = healthLevel({
    lastAt: h.billing.last_event_at,
    now,
    warnHours: 72,
    badHours: 24 * 7,
    problems: h.billing.stale_periods,
  });
  const digestLevel = healthLevel({ lastAt: h.cron.digest_last_at, now, warnHours: 30, badHours: 72 });
  const alertsLevel: HealthLevel = !cronConfigured
    ? "unknown"
    : healthLevel({ lastAt: h.cron.alerts_last_run_at, now, warnHours: 1, badHours: 6, problems: h.cron.alerts_last_error ? 1 : 0 });
  const blockedTotal = h.auth.blocked_24h.reduce((s, b) => s + b.blocked, 0);

  return (
    <>
      <PageHead
        title={title}
        lead="Da li webhookovi, zakazani poslovi i prijave rade kako treba."
        readOnly={readOnly}
        actions={<Link className="btn btn-o" href="/admin/sistem" prefetch={false}>Osveži</Link>}
      />

      {canFix ? <PaddleFailuresCard failures={failures?.data ?? null} now={now} /> : null}

      <div className="grid mb16">
        <section className="card c6" aria-labelledby="h-billing">
          <div className="sec-h">
            <h2 id="h-billing">Naplata · Paddle webhookovi</h2>
            <Status level={billingLevel} />
          </div>
          <Kv
            rows={[
              ["Poslednji događaj", <When key="l" at={h.billing.last_event_at} now={now} />],
              ["Događaja (24 h / 7 d)", `${fmt(h.billing.events_24h)} / ${fmt(h.billing.events_7d)}`],
              ["Kasni sa uplatom (past_due)", h.billing.past_due ? <b key="p">{fmt(h.billing.past_due)}</b> : "0"],
              ["Najstarije kašnjenje", h.billing.past_due_oldest_at ? <When key="o" at={h.billing.past_due_oldest_at} now={now} /> : "—"],
              ["Aktivne pretplate sa isteklim periodom", h.billing.stale_periods ? <b key="s" className="neg">{fmt(h.billing.stale_periods)}</b> : "0"],
            ]}
          />
          {h.billing.stale_periods > 0 ? (
            <p className="callout w xs mt8">
              Pretplata je „aktivna“, a period je istekao pre više od dana: verovatno je propušten webhook za obnovu. Proveri Paddle → Notifications.
            </p>
          ) : null}
          {h.billing.types_7d.length ? (
            <table className="tbl mt8">
              <caption className="xs dim">Vrste događaja (7 d)</caption>
              <tbody>
                {h.billing.types_7d.map((t) => (
                  <tr key={t.type}>
                    <td className="mono xs">{t.type}</td>
                    <td className="num">{fmt(t.count)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </section>

        <section className="card c6" aria-labelledby="h-cron">
          <div className="sec-h">
            <h2 id="h-cron">Zakazani poslovi</h2>
            <Status level={digestLevel === "bad" || alertsLevel === "bad" ? "bad" : digestLevel === "warn" || alertsLevel === "warn" ? "warn" : digestLevel} />
          </div>
          <Kv
            rows={[
              ["Dnevni digest · poslednje slanje", <When key="d" at={h.cron.digest_last_at} now={now} />],
              ["Upozorenja · poslednje pokretanje", cronConfigured ? <When key="a" at={h.cron.alerts_last_run_at} now={now} /> : <span key="a" className="dim">CRON_SECRET nije podešen</span>],
              ["Upozorenja · pokretanja (24 h)", fmt(h.cron.alerts_runs_24h)],
              ["Upozorenja na čekanju", fmt(h.cron.alerts_pending)],
              ["Poslednja greška slanja", h.cron.alerts_last_error ? <span key="e" className="neg xs">{h.cron.alerts_last_error}</span> : "—"],
            ]}
          />
          <h3 className="xs dim mt8">Digest slanja po danu (7 d)</h3>
          <DigestBars days={h.cron.digest_days} />
        </section>

        <section className="card c6" aria-labelledby="h-auth">
          <div className="sec-h">
            <h2 id="h-auth">Prijave i blokade</h2>
            <Status level={blockedTotal > 200 ? "warn" : "ok"} />
          </div>
          <Kv
            rows={[
              ["Prijava (24 h)", `${fmt(h.auth.logins_24h)} · ${fmt(h.auth.users_24h)} korisnika`],
              ["Blokiranih pokušaja (24 h)", fmt(blockedTotal)],
              ["Admin prijave sa nove IP (7 d)", h.auth.admin_new_ip_7d ? <b key="n" className="neg">{fmt(h.auth.admin_new_ip_7d)}</b> : "0"],
              ["Praćenje prijava od", h.auth.tracking_since ? formatDateTime(h.auth.tracking_since) : "još nema prijava"],
            ]}
          />
          {h.auth.blocked_24h.length ? (
            <table className="tbl mt8">
              <thead>
                <tr>
                  <th>Ograničenje</th>
                  <th className="num">Ključeva</th>
                  <th className="num">Odbijeno</th>
                </tr>
              </thead>
              <tbody>
                {h.auth.blocked_24h.map((b) => (
                  <tr key={b.bucket}>
                    <td>{BUCKET_LABEL[b.bucket] ?? b.bucket}</td>
                    <td className="num">{fmt(b.keys)}</td>
                    <td className="num">{fmt(b.blocked)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="xs dim mt8">Nijedan zahtev nije blokiran u poslednja 24 h.</p>
          )}
        </section>

        <section className="card c6" aria-labelledby="h-channels">
          <div className="sec-h">
            <h2 id="h-channels">Upozorenja vlasniku</h2>
            <Status level={!cronConfigured || (!channels.telegram && !channels.email) ? "unknown" : alertsLevel} />
          </div>
          <Kv
            rows={[
              ["Zakazivač (CRON_SECRET)", cronConfigured ? "podešen" : <span key="c" className="neg">nije podešen</span>],
              ["Telegram", channels.telegram ? "podešen" : <span key="t" className="dim">nije podešen</span>],
              ["Email (Resend)", channels.email ? "podešen" : <span key="m" className="dim">nije podešen</span>],
            ]}
          />
          <p className="xs dim mt8">
            Šalje se: neuspelo plaćanje, tiket bez odgovora duže od 24 h, nagli skok registracija, opasna akcija drugog admina i admin prijava sa nove IP adrese.
            Poruke ne sadrže imena ni emailove korisnika, samo link ka panelu.
          </p>
        </section>

        {h.auth.admin_logins ? (
          <section className="card c12" aria-labelledby="h-admin-logins">
            <div className="sec-h">
              <h2 id="h-admin-logins">Admin prijave (30 d)</h2>
            </div>
            {h.auth.admin_logins.length ? (
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Admin</th>
                    <th>Vreme</th>
                    <th>IP</th>
                    <th>Uređaj</th>
                  </tr>
                </thead>
                <tbody>
                  {h.auth.admin_logins.map((l, i) => (
                    <tr key={`${l.user_id}-${l.at}-${i}`}>
                      <td>{l.name}</td>
                      <td><time dateTime={l.at}>{formatDateTime(l.at)}</time></td>
                      <td className="mono xs">
                        {l.ip ?? "—"} {l.new_ip ? <span className="badge badge-warning">nova IP</span> : null}
                      </td>
                      <td className="xs dim" style={{ maxWidth: 320, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={l.user_agent ?? ""}>
                        {l.user_agent ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="xs dim">Još nema zabeleženih admin prijava.</p>
            )}
          </section>
        ) : null}

        {h.alerts ? (
          <section className="card c12" aria-labelledby="h-alerts">
            <div className="sec-h">
              <h2 id="h-alerts">Poslednja upozorenja</h2>
            </div>
            {h.alerts.length ? (
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Vrsta</th>
                    <th>Poruka</th>
                    <th>Nastalo</th>
                    <th>Poslato</th>
                  </tr>
                </thead>
                <tbody>
                  {h.alerts.map((a) => (
                    <tr key={a.id}>
                      <td><span className="badge">{ALERT_KIND_LABEL[a.kind] ?? a.kind}</span></td>
                      <td>
                        {a.link ? <Link href={a.link} prefetch={false}>{a.title}</Link> : a.title}
                        <div className="xs dim">{a.body}</div>
                      </td>
                      <td><time dateTime={a.created_at}>{formatDateTime(a.created_at)}</time></td>
                      <td className="xs">
                        {a.sent_at ? formatDateTime(a.sent_at) : a.last_error ? <span className="neg">{a.last_error} ({a.attempts}×)</span> : <span className="dim">čeka</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="xs dim">Nema upozorenja.</p>
            )}
          </section>
        ) : null}
      </div>
    </>
  );
}

function PaddleFailuresCard({ failures, now }: { failures: PaddleFailures | null; now: Date }) {
  const open = failures?.rows.filter((r) => !r.resolved_at) ?? [];
  const done = failures?.rows.filter((r) => r.resolved_at) ?? [];
  return (
    <section className="card mb16" id="paddle-dogadjaji" aria-labelledby="h-paddle-failures">
      <div className="sec-h">
        <h2 id="h-paddle-failures">Neobrađeni Paddle događaji</h2>
        {failures ? (
          <span className={`badge ${failures.open ? "badge-danger" : "badge-success"}`}>{failures.open ? `${fmt(failures.open)} otvoreno` : "Sve obrađeno"}</span>
        ) : null}
      </div>
      {!failures ? (
        <p className="xs dim">Učitavanje nije uspelo (da li je primenjena migracija admin_insight?).</p>
      ) : failures.rows.length === 0 ? (
        <p className="xs dim">Nema neuspelih webhookova. Ovde se pojavljuje svaki događaj pretplate koji nije mogao da se upiše.</p>
      ) : (
        <>
          <p className="xs dim" style={{ marginTop: 0 }}>
            „Ponovo obradi“ učitava trenutno stanje pretplate iz Paddle-a i upisuje ga (traži 2FA kod). Paddle i sam ponavlja slanje, pa se deo
            događaja reši automatski.
          </p>
          <table className="tbl">
            <thead>
              <tr>
                <th>Događaj</th>
                <th>Korisnik</th>
                <th>Razlog</th>
                <th>Poslednji pokušaj</th>
                <th aria-label="Akcije" />
              </tr>
            </thead>
            <tbody>
              {[...open, ...done].map((r) => (
                <tr key={r.event_id} style={r.resolved_at ? { opacity: 0.6 } : undefined}>
                  <td>
                    <b className="sm">{r.event_type}</b>
                    <div className="mono xs dim">{r.event_id}</div>
                    {r.subscription_id ? <div className="mono xs dim">{r.subscription_id}</div> : null}
                  </td>
                  <td className="sm">
                    {r.user_id ? (
                      <Link href={`/admin/korisnici?n=${r.user_id}`} prefetch={false}>
                        {r.email ?? r.user_id.slice(0, 8)}
                      </Link>
                    ) : (
                      <span className="dim">{r.customer_id ?? "—"}</span>
                    )}
                  </td>
                  <td className="sm">
                    {PADDLE_FAILURE_REASON[r.reason] ?? r.reason}
                    {r.attempts > 1 ? <span className="xs dim"> · {r.attempts}×</span> : null}
                  </td>
                  <td className="xs">
                    <span title={formatDateTime(r.last_failed_at)}>{formatAgo(r.last_failed_at, now)}</span>
                  </td>
                  <td style={{ textAlign: "right" }}>
                    {r.resolved_at ? (
                      <span className="xs dim">
                        {PADDLE_RESOLUTION_LABEL[r.resolution ?? ""] ?? r.resolution} · {formatAgo(r.resolved_at, now)}
                      </span>
                    ) : (
                      <PaddleFailureActions eventId={r.event_id} canRetry={Boolean(r.subscription_id)} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
