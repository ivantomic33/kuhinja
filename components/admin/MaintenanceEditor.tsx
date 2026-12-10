"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AdminIcon, AdminLogo } from "@/components/admin/AdminIcon";
import { saveMaintenanceMessageAction } from "@/lib/admin/actions";
import { belgradeLocalToIso, formatNumericDate, formatTime, isoToBelgradeLocal } from "@/lib/admin/format";
import * as sr from "@/lib/i18n/sr";
import { srAdmin } from "@/lib/i18n/sr-admin";

const t = srAdmin.odrzavanje;

/** Message + ETA + auto-off editor with the live user preview (shot 44). */
export function MaintenanceEditor({
  initial,
}: {
  initial: { title: string | null; message: string | null; eta: string | null; autoOffAt: string | null };
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initial.title ?? sr.maintenance.defaultTitle);
  const [message, setMessage] = useState(initial.message ?? sr.maintenance.defaultMessage);
  const [eta, setEta] = useState(initial.eta ? isoToBelgradeLocal(initial.eta) : "");
  const [autoOff, setAutoOff] = useState(initial.autoOffAt ? isoToBelgradeLocal(initial.autoOffAt) : "");
  const [reason, setReason] = useState<string>(t.saveReason);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const etaIso = eta ? belgradeLocalToIso(eta) : null;

  function save() {
    setMsg(null);
    start(async () => {
      const result = await saveMaintenanceMessageAction({
        title: title.trim(),
        message: message.trim(),
        eta: etaIso,
        autoOffAt: autoOff ? belgradeLocalToIso(autoOff) : null,
        reason: reason.trim(),
      });
      if ("error" in result && result.error) setMsg({ ok: false, text: result.error.message });
      else {
        setMsg({ ok: true, text: srAdmin.korisnici.done });
        router.refresh();
      }
    });
  }

  return (
    <div className="grid">
      <section className="card c6">
        <div className="sec-h">
          <h2>{t.message}</h2>
        </div>
        <div style={{ padding: "16px 20px 20px", display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="fld">
            <label htmlFor="m-title">{t.titleField}</label>
            <input id="m-title" className="input" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="fld">
            <label htmlFor="m-body">{t.body}</label>
            <textarea id="m-body" className="input" style={{ minHeight: 96 }} value={message} maxLength={240} onChange={(e) => setMessage(e.target.value)} />
            <span className="help">{t.count(message.length)}</span>
          </div>
          <div className="row2">
            <div className="fld">
              <label htmlFor="m-eta">{t.eta}</label>
              <input id="m-eta" className="input" type="datetime-local" value={eta} onChange={(e) => setEta(e.target.value)} />
            </div>
            <div className="fld">
              <label htmlFor="m-auto">{t.autoOff}</label>
              <input id="m-auto" className="input" type="datetime-local" value={autoOff} onChange={(e) => setAutoOff(e.target.value)} />
              <span className="help">{t.autoOffHelp}</span>
            </div>
          </div>
          <div className="fld">
            <label htmlFor="m-reason">
              {srAdmin.korisnici.reason} <span className="req">*</span>
            </label>
            <input id="m-reason" className="input" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
            <span className="help">{srAdmin.korisnici.reasonHelp}</span>
          </div>
          <div className="callout i">
            <AdminIcon name="info" />
            <div>{t.adminsBypass}</div>
          </div>
          {msg ? (
            <p className={msg.ok ? "form-ok" : "form-error"} role={msg.ok ? "status" : "alert"}>
              {msg.text}
            </p>
          ) : null}
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-primary" disabled={pending || reason.trim().length < 3} onClick={save}>
              {t.save}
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
            <div className="chrome">
              <i />
              <i />
              <i />
              <span>foodrino.com/tabla</span>
            </div>
            <div className="mpage">
              <span className="logo">
                <AdminLogo />
              </span>
              <span className="mic">
                <AdminIcon name="wrench" className="ico-6" />
              </span>
              <h3>{title}</h3>
              <p>{message}</p>
              {etaIso ? (
                <span className="eta">
                  <AdminIcon name="calendar" />
                  <span>
                    {t.etaLine(formatTime(etaIso), formatNumericDate(etaIso))[0]}
                    <b>{formatTime(etaIso)}</b>
                    {t.etaLine(formatTime(etaIso), formatNumericDate(etaIso))[2]}
                  </span>
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
