import Link from "next/link";
import { AccountActions, ManualPlanForm, NoteForm } from "@/components/admin/AccountDrawer";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { DeniedCard, LoadError, PageHead, PLAN_META, PlanBadge, fmt, initials, planLabel } from "@/components/admin/ui";
import { formatAgo, formatDayMonth, formatNumericDate, formatTime } from "@/lib/admin/format";
import { intervalFromPriceId } from "@/lib/admin/interval";
import { loadAccountDetail, loadAccounts, type AccountDetail, type AccountStatus } from "@/lib/admin/loaders";
import { adminPage } from "@/lib/admin/page";
import { sr } from "@/lib/i18n/sr";

const k = sr.admin.korisnici;
const PAGE_SIZE = 25;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PLAN_FILTERS = ["free", "starter", "pro", "team", "business"] as const;
const SOURCE_FILTERS = ["paddle", "manual", "free"] as const;
const STATUS_FILTERS = ["active", "past_due", "manual_expired", "unconfirmed", "suspended"] as const;

const STATUS_CLASS: Record<AccountStatus, string> = {
  active: "badge-success",
  past_due: "badge-warning",
  manual_expired: "badge-warning",
  unconfirmed: "",
  suspended: "badge-danger",
};

type Search = { q?: string; plan?: string; source?: string; status?: string; page?: string; n?: string; form?: string };

function pick<T extends readonly string[]>(value: string | undefined, allowed: T): T[number] | null {
  return value && (allowed as readonly string[]).includes(value) ? (value as T[number]) : null;
}

function hrefWith(base: Record<string, string | null | undefined>, patch: Record<string, string | null | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...base, ...patch })) if (value) params.set(key, value);
  const qs = params.toString();
  return `/admin/korisnici${qs ? `?${qs}` : ""}`;
}

function StatusBadge({ status }: { status: AccountStatus }) {
  return <span className={`badge ${STATUS_CLASS[status]}`}>{k.status[status]}</span>;
}

export default async function AdminAccountsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { session, allowed, title } = await adminPage("korisnici");
  if (!allowed) return <DeniedCard role={session.role} page="korisnici" pageTitle={title} />;
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 100);
  const plan = pick(sp.plan, PLAN_FILTERS);
  const source = pick(sp.source, SOURCE_FILTERS);
  const status = pick(sp.status, STATUS_FILTERS);
  const page = Math.max(1, Math.min(10_000, Number.parseInt(sp.page ?? "1", 10) || 1));
  const selected = sp.n && UUID.test(sp.n) ? sp.n : null;
  const base = { q: q || null, plan, source, status, page: page > 1 ? String(page) : null };

  const [list, detail] = await Promise.all([
    loadAccounts(session, { search: q, plan, source, status, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }),
    selected ? loadAccountDetail(session, selected) : Promise.resolve(null),
  ]);

  if (!list.data) {
    return (
      <>
        <PageHead title={k.title} lead="" />
        <LoadError />
      </>
    );
  }
  const { total, venues_total: venuesTotal, rows } = list.data;
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(total, page * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const now = new Date();

  return (
    <>
      <PageHead title={k.title} lead={k.lead(fmt(total), fmt(venuesTotal))} />
      <section className="card">
        <form className="filters" method="get" action="/admin/korisnici" role="search">
          <div className="search">
            <AdminIcon name="search" />
            <input className="input" name="q" defaultValue={q} placeholder={k.search} aria-label={k.searchLabel} maxLength={100} />
          </div>
          <select className="select" name="plan" aria-label={k.plan} defaultValue={plan ?? ""}>
            <option value="">{k.allPlans}</option>
            {PLAN_FILTERS.map((p) => (
              <option key={p} value={p}>
                {PLAN_META[p].label}
              </option>
            ))}
          </select>
          <select className="select" name="source" aria-label="Izvor paketa" defaultValue={source ?? ""}>
            <option value="">{k.allSources}</option>
            <option value="paddle">{k.sourcePaddle}</option>
            <option value="manual">{k.sourceManual}</option>
            <option value="free">{k.sourceFree}</option>
          </select>
          <select className="select" name="status" aria-label="Status" defaultValue={status ?? ""}>
            <option value="">{k.allStatuses}</option>
            {STATUS_FILTERS.map((s) => (
              <option key={s} value={s}>
                {k.status[s]}
              </option>
            ))}
          </select>
          <button type="submit" className="btn btn-o">
            {k.filter}
          </button>
        </form>
        {rows.length === 0 ? (
          <p className="dim sm" style={{ padding: "24px 20px" }}>
            {k.empty}
          </p>
        ) : (
          <>
            <div className="tbl-wrap" style={{ overflowX: "auto" }}>
              <table className="tbl">
                <thead>
                  <tr>
                    {k.headers.map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((u) => (
                    <tr key={u.user_id} className={selected === u.user_id ? "sel" : ""}>
                      <td>
                        <Link className="u" href={hrefWith(base, { n: u.user_id })}>
                          <span className="avatar">{initials(u.name ?? u.email)}</span>
                          <span>
                            <b>{u.name ?? "—"}</b>
                            <small>{u.email}</small>
                          </span>
                        </Link>
                      </td>
                      <td className="sm">{u.venue ?? "—"}</td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <PlanBadge plan={u.plan} manual={u.source === "manual"} />
                      </td>
                      <td>
                        <StatusBadge status={u.status} />
                      </td>
                      <td className="sm dim">{formatNumericDate(u.created_at)}</td>
                      <td className="sm dim" style={{ whiteSpace: "nowrap" }}>
                        {u.last_sign_in_at ? formatAgo(u.last_sign_in_at, now) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="ucards">
              {rows.map((u) => (
                <Link key={u.user_id} href={hrefWith(base, { n: u.user_id })}>
                  <span className="avatar" style={{ width: 36, height: 36, flexShrink: 0 }}>
                    {initials(u.name ?? u.email)}
                  </span>
                  <span style={{ minWidth: 0, flex: 1 }}>
                    <b className="sm" style={{ display: "block" }}>
                      {u.name ?? u.email ?? "—"}
                    </b>
                    <small className="xs dim" style={{ display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {u.venue ?? "—"}
                    </small>
                  </span>
                  <span className="end">
                    <span>
                      <PlanBadge plan={u.plan} manual={u.source === "manual"} />
                    </span>
                    {u.status !== "active" ? <StatusBadge status={u.status} /> : null}
                  </span>
                </Link>
              ))}
            </div>
          </>
        )}
        <div className="pager">
          <span>{k.pager(from, to, fmt(total))}</span>
          <span className="pg">
            {page > 1 ? (
              <Link href={hrefWith(base, { page: String(page - 1) })} aria-label={k.prev} style={{ transform: "rotate(180deg)" }}>
                <AdminIcon name="chevronR" />
              </Link>
            ) : null}
            <Link aria-current="page" href={hrefWith(base, {})}>
              {page}
            </Link>
            {page < pages ? (
              <Link href={hrefWith(base, { page: String(page + 1) })} aria-label={k.next}>
                <AdminIcon name="chevronR" />
              </Link>
            ) : null}
          </span>
        </div>
      </section>
      {selected ? (
        <Drawer
          detail={detail?.data ?? null}
          closeHref={hrefWith(base, {})}
          selfHref={hrefWith(base, { n: selected })}
          formHref={hrefWith(base, { n: selected, form: "plan" })}
          form={sp.form === "plan"}
        />
      ) : null}
    </>
  );
}

function Drawer({
  detail,
  closeHref,
  selfHref,
  formHref,
  form,
}: {
  detail: AccountDetail | null;
  closeHref: string;
  selfHref: string;
  formHref: string;
  form: boolean;
}) {
  const close = (
    <Link className="x" href={closeHref} aria-label={k.close}>
      <AdminIcon name="x" />
    </Link>
  );
  if (!detail) {
    return (
      <>
        <Link className="scrim" href={closeHref} aria-label={k.close} />
        <aside className="drawer" aria-label={k.drawerLabel}>
          <div className="dh">
            <div style={{ minWidth: 0 }}>
              <h2>{k.deniedRow}</h2>
            </div>
            {close}
          </div>
        </aside>
      </>
    );
  }
  const name = detail.name ?? detail.email ?? "—";
  const sub = detail.subscription;
  const paddleActive = sub && ["active", "trialing", "past_due"].includes(sub.status) && sub.plan !== "free" ? sub : null;
  const interval = paddleActive ? intervalFromPriceId(paddleActive.price_id) : null;
  const manual = detail.manual;
  const planInfo = manual
    ? `${planLabel(manual.plan)} · ${k.manualSuffix}`
    : paddleActive
      ? `${planLabel(paddleActive.plan)} · ${interval === "yearly" ? k.paddleYearly : k.paddleMonthly}`
      : planLabel(detail.plan);
  const subText = manual ? (
    manual.ends_at ? formatNumericDate(manual.ends_at) : k.noExpiry
  ) : paddleActive ? (
    paddleActive.status === "past_due" ? (
      <span className="warn-t">{k.subLate(formatDayMonth(paddleActive.since ?? paddleActive.current_period_end ?? new Date()))}</span>
    ) : (
      k.subActive(paddleActive.current_period_end ? formatNumericDate(paddleActive.current_period_end) : "—")
    )
  ) : detail.manual_last_expired ? (
    <span className="warn-t">{k.manualExpiredOn(planLabel(detail.manual_last_expired.plan), formatDayMonth(detail.manual_last_expired.ends_at))}</span>
  ) : (
    k.subNone
  );
  const providers = detail.providers.length
    ? detail.providers.map((p) => (p === "google" ? k.providerGoogle : k.providerEmail)).join(", ")
    : k.providerEmail;
  const now = new Date();
  const badges = (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      <PlanBadge plan={detail.plan} manual={Boolean(manual)} />
      <StatusBadge status={detail.status} />
    </div>
  );
  const kv = (
    <div className="blk">
      <dl className="kv">
        <div>
          <dt>{k.kv.venue}</dt>
          <dd>{detail.venue ?? "—"}</dd>
        </div>
        <div>
          <dt>{k.kv.members}</dt>
          <dd>
            {detail.members}
            {detail.member_limit ? ` / ${detail.member_limit}` : ""}
          </dd>
        </div>
        <div>
          <dt>{k.kv.registered}</dt>
          <dd>{formatNumericDate(detail.created_at)}</dd>
        </div>
        <div>
          <dt>{k.kv.lastActivity}</dt>
          <dd>{detail.last_sign_in_at ? formatAgo(detail.last_sign_in_at, now) : "—"}</dd>
        </div>
        <div>
          <dt>{k.kv.plan}</dt>
          <dd>{planInfo}</dd>
        </div>
        <div>
          <dt>{manual ? k.kv.manualEnds : k.kv.paddle}</dt>
          <dd>{subText}</dd>
        </div>
        <div>
          <dt>{k.kv.signIn}</dt>
          <dd>{providers}</dd>
        </div>
        <div>
          <dt>{k.kv.email}</dt>
          <dd>{detail.email_confirmed_at ? k.confirmed : <span className="warn-t">{k.notConfirmed}</span>}</dd>
        </div>
      </dl>
    </div>
  );
  const header = (
    <div className="dh">
      <span className="avatar">{initials(name)}</span>
      <div style={{ minWidth: 0 }}>
        <h2>{name}</h2>
        <small>{detail.email}</small>
      </div>
      {close}
    </div>
  );

  if (form) {
    return (
      <>
        <Link className="scrim" href={closeHref} aria-label={k.close} />
        <aside className="drawer" aria-label={k.drawerLabel}>
          {header}
          <ManualPlanForm
            userId={detail.user_id}
            closeHref={selfHref}
            currentManual={manual?.plan ?? null}
            paddle={
              paddleActive && paddleActive.status !== "past_due"
                ? { plan: paddleActive.plan, price: PLAN_META[paddleActive.plan]?.price ?? 0, nextBilling: paddleActive.current_period_end }
                : null
            }
            before={badges}
            after={kv}
          />
        </aside>
      </>
    );
  }

  const sentText = detail.confirmation_sent_at
    ? k.resendSent(formatDayMonth(detail.confirmation_sent_at), formatTime(detail.confirmation_sent_at))
    : null;
  return (
    <>
      <Link className="scrim" href={closeHref} aria-label={k.close} />
      <aside className="drawer" aria-label={k.drawerLabel}>
        {header}
        <div className="db">
          {badges}
          {kv}
          <AccountActions
            userId={detail.user_id}
            email={detail.email}
            name={name}
            venue={detail.venue ?? "—"}
            confirmed={Boolean(detail.email_confirmed_at)}
            confirmationSentText={sentText}
            suspended={Boolean(detail.suspension)}
            suspendedText={detail.suspension ? k.suspended(formatNumericDate(detail.suspension.at)) : null}
            members={detail.members}
            isTargetAdmin={detail.is_admin}
          />
          <div className="blk">
            <h3>
              {k.notes}
              <span style={{ textTransform: "none", letterSpacing: 0, fontWeight: 500 }}>{k.notesSub}</span>
            </h3>
            <div className="notes">
              {detail.notes.length === 0 ? <p className="xs dim">{k.notesEmpty}</p> : null}
              {detail.notes.map((note) => (
                <div className="nt" key={note.id}>
                  {note.body}
                  <small>
                    {note.author} · {formatNumericDate(note.at)}
                  </small>
                </div>
              ))}
              <NoteForm userId={detail.user_id} />
            </div>
          </div>
        </div>
        <div className="df">
          <Link className="btn btn-primary" href={formHref}>
            <AdminIcon name="crown" />
            {k.grant}
          </Link>
        </div>
      </aside>
    </>
  );
}
