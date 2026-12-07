"use client";

import { useState, useTransition } from "react";
import { useStepUp } from "@/components/admin/StepUp";
import { sendCampaignAction } from "@/lib/admin/actions";
import { srAdmin } from "@/lib/i18n/sr-admin";

const t = srAdmin.kampanje;
const fmt = (n: number) => new Intl.NumberFormat("de-DE").format(n);

/** Plain-text campaign form: test to self first, then send to all (second click confirms, server asks fresh 2FA). */
export function CampaignEditor({ recipients, adminEmail }: { recipients: number; adminEmail: string }) {
  const run = useStepUp();
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [reason, setReason] = useState("");
  const [armed, setArmed] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const valid = subject.trim().length >= 3 && text.trim().length >= 10 && reason.trim().length >= 3;

  function send(test: boolean) {
    if (!test && !armed) return setArmed(true);
    setArmed(false);
    setMsg(null);
    start(async () => {
      const result = await run(() => sendCampaignAction({ subject: subject.trim(), text: text.trim(), reason: reason.trim(), test }));
      if ("error" in result && result.error) setMsg({ ok: false, text: result.error.message });
      else if ("data" in result && result.data) {
        const { sent, failed } = result.data;
        setMsg({ ok: failed === 0, text: test && sent === 1 ? t.testSent(adminEmail) : t.sent(sent, failed) });
      }
    });
  }

  return (
    <div className="grid">
      <section className="card c6">
        <div className="sec-h">
          <h2>{t.new}</h2>
          <span className="dim sm">{t.recipients(fmt(recipients))}</span>
        </div>
        <div style={{ padding: "16px 20px 20px", display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="fld">
            <label htmlFor="c-subject">{t.subject}</label>
            <input id="c-subject" className="input" value={subject} maxLength={150} onChange={(e) => setSubject(e.target.value)} />
          </div>
          <div className="fld">
            <label htmlFor="c-body">{t.body}</label>
            <textarea id="c-body" className="input" rows={12} value={text} maxLength={10_000} onChange={(e) => setText(e.target.value)} />
            <span className="help">{t.bodyHelp}</span>
          </div>
          <div className="fld">
            <label htmlFor="c-reason">
              {srAdmin.korisnici.reason} <span className="req">*</span>
            </label>
            <input id="c-reason" className="input" value={reason} maxLength={500} placeholder={srAdmin.korisnici.reasonPlaceholder} onChange={(e) => setReason(e.target.value)} />
          </div>
          {msg ? (
            <p className={msg.ok ? "form-ok" : "form-error"} role={msg.ok ? "status" : "alert"}>
              {msg.text}
            </p>
          ) : null}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-o" disabled={!valid || pending} onClick={() => send(true)}>
              {t.test}
            </button>
            <button type="button" className="btn btn-primary" disabled={!valid || pending || recipients === 0} onClick={() => send(false)} onBlur={() => setArmed(false)}>
              {armed ? t.confirm(fmt(recipients)) : t.send(fmt(recipients))}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
