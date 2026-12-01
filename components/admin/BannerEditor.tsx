"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { endBannerAction, saveBannerAction } from "@/lib/admin/actions";
import { belgradeLocalToIso, formatDayMonth, formatNumericDate, formatTime, isoToBelgradeLocal } from "@/lib/admin/format";
import { sr } from "@/lib/i18n/sr";

const t = sr.admin.obavestenja;
const PLANS = [
  ["free", "Free"],
  ["starter", "Starter"],
  ["pro", "Pro"],
  ["team", "Team"],
  ["business", "Business"],
] as const;
type Kind = "info" | "novo" | "upozorenje";
type PlanKey = (typeof PLANS)[number][0];
const KIND_ICON = { info: "info", novo: "sparkle", upozorenje: "alert" } as const;

export type BannerRow = { id: string; body: string; kind: string; starts_at: string; ends_at: string; plans: string[]; link: string | null; status: string };

/** New banner form + live preview + active/scheduled list (shot 45). */
export function BannerEditor({ banners, audience, nowIso }: { banners: BannerRow[]; audience: Record<string, number>; nowIso: string }) {
  const serverNow = Date.parse(nowIso);
  const router = useRouter();
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<Kind>("novo");
  const [from, setFrom] = useState(() => isoToBelgradeLocal(new Date(serverNow + 3_600_000)));
  const [to, setTo] = useState(() => isoToBelgradeLocal(new Date(serverNow + 14 * 86_400_000)));
  const [plans, setPlans] = useState<PlanKey[]>(["starter", "pro", "team", "business"]);
  const [link, setLink] = useState("");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const fromIso = from ? belgradeLocalToIso(from) : null;
  const toIso = to ? belgradeLocalToIso(to) : null;
  const reach = plans.reduce((sum, p) => sum + Number(audience[p] ?? 0), 0);
  const valid = body.trim().length > 0 && fromIso && toIso && plans.length > 0 && reason.trim().length >= 3;

  function toggle(plan: PlanKey) {
    setPlans((current) => (current.includes(plan) ? current.filter((p) => p !== plan) : [...current, plan]));
  }

  function save(schedule: boolean) {
    if (!fromIso || !toIso) return;
    setMsg(null);
    start(async () => {
      const result = await saveBannerAction({
        id: null,
        body: body.trim(),
        kind,
        startsAt: fromIso,
        endsAt: toIso,
        plans,
        link: link.trim() || null,
        schedule,
        reason: reason.trim(),
      });
      if ("error" in result && result.error) setMsg({ ok: false, text: result.error.message });
      else {
        setMsg({ ok: true, text: sr.admin.korisnici.done });
        setBody("");
        setReason("");
        router.refresh();
      }
    });
  }

  function end(id: string) {
    start(async () => {
      const result = await endBannerAction({ id, reason: t.endReason });
      if ("error" in result && result.error) setMsg({ ok: false, text: result.error.message });
      else router.refresh();
    });
  }

  const now = serverNow;
  return (
    <div className="grid">
      <section className="card c6">
        <div className="sec-h">
          <h2>{t.new}</h2>
        </div>
        <div style={{ padding: "16px 20px 20px", display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="fld">
            <label htmlFor="b-body">{t.text}</label>
            <textarea id="b-body" className="input" value={body} maxLength={160} onChange={(e) => setBody(e.target.value)} />
            <span className="help">{t.count(body.length)}</span>
          </div>
          <div className="fld">
            <span className="lb">{t.type}</span>
            <div className="seg" role="group" aria-label={t.type}>
              {(["info", "novo", "upozorenje"] as const).map((k) => (
                <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
                  {t.kinds[k]}
                </button>
              ))}
            </div>
          </div>
          <div className="row2">
            <div className="fld">
              <label htmlFor="b-from">{t.from}</label>
              <input id="b-from" className="input" type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="fld">
              <label htmlFor="b-to">{t.to}</label>
              <input id="b-to" className="input" type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          </div>
          <div className="fld">
            <span className="lb">{t.plans}</span>
            <div className="chipsel" role="group" aria-label={t.plans}>
              {PLANS.map(([key, label]) => (
                <button key={key} type="button" aria-pressed={plans.includes(key)} onClick={() => toggle(key)}>
                  {plans.includes(key) ? <AdminIcon name="check" /> : null}
                  {label}
                </button>
              ))}
            </div>
            <span className="help">{t.audience(new Intl.NumberFormat("de-DE").format(reach))}</span>
          </div>
          <div className="fld">
            <label htmlFor="b-link">{t.link}</label>
            <input id="b-link" className="input" value={link} placeholder="/uvoz-kase" maxLength={200} onChange={(e) => setLink(e.target.value)} />
          </div>
          <div className="fld">
            <label htmlFor="b-reason">
              {sr.admin.korisnici.reason} <span className="req">*</span>
            </label>
            <input id="b-reason" className="input" value={reason} maxLength={500} placeholder={sr.admin.korisnici.reasonPlaceholder} onChange={(e) => setReason(e.target.value)} />
          </div>
          {msg ? (
            <p className={msg.ok ? "form-ok" : "form-error"} role={msg.ok ? "status" : "alert"}>
              {msg.text}
            </p>
          ) : null}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-o" disabled={!valid || pending} onClick={() => save(false)}>
              {t.draft}
            </button>
            <button type="button" className="btn btn-primary" disabled={!valid || pending} onClick={() => save(true)}>
              {t.schedule(fromIso ? formatDayMonth(fromIso) : "")}
            </button>
          </div>
        </div>
      </section>
      <section className="card c6">
        <div className="sec-h">
          <h2>{t.preview}</h2>
          <span className="dim sm">{t.previewSub}</span>
        </div>
        <div style={{ padding: "16px 20px 20px" }}>
          <div className="pv">
            <div className="bprev">
              <AdminIcon name={KIND_ICON[kind]} />
              <span>{body || "…"}</span>
              {link ? <a>{t.look}</a> : null}
            </div>
            <div className="mini-app">
              <div className="ms">
                <i style={{ width: "70%" }} />
                <i />
                <i />
                <i style={{ width: "60%" }} />
                <i />
              </div>
              <div className="mm">
                <div />
                <div />
                <div />
                <i style={{ gridColumn: "1/-1", width: "50%" }} />
                <i style={{ gridColumn: "1/-1" }} />
              </div>
            </div>
          </div>
          <p className="xs dim" style={{ margin: "18px 0 8px", fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase" }}>
            {t.list}
          </p>
          <ul className="lst" style={{ border: "1px solid var(--border)", borderRadius: 12 }}>
            {banners.length === 0 ? (
              <li>
                <div className="t">
                  <small>{t.empty}</small>
                </div>
              </li>
            ) : (
              banners.map((b) => {
                const live = b.status === "scheduled" && Date.parse(b.starts_at) <= now;
                const k = (["info", "novo", "upozorenje"].includes(b.kind) ? b.kind : "info") as Kind;
                const planText = b.plans.length >= 5 ? t.allPlans : b.plans.map((p) => PLANS.find((x) => x[0] === p)?.[1] ?? p).join(", ");
                return (
                  <li key={b.id}>
                    <span className={`ic ${k === "upozorenje" ? "y" : ""}`}>
                      <AdminIcon name={KIND_ICON[k]} />
                    </span>
                    <div className="t">
                      <b>{b.body}</b>
                      <small>
                        {t.kinds[k]} · {planText} · {formatNumericDate(b.starts_at)} {formatTime(b.starts_at)} – {formatNumericDate(b.ends_at)} {formatTime(b.ends_at)}
                      </small>
                    </div>
                    <span className={`badge ${live ? "badge-success" : ""}`}>{b.status === "draft" ? t.draftBadge : live ? t.active : t.scheduled}</span>
                    <button type="button" className="btn btn-o btn-sm" disabled={pending} onClick={() => end(b.id)}>
                      {t.end}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      </section>
    </div>
  );
}
