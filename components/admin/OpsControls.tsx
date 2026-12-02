"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { ConfirmModal } from "@/components/admin/ConfirmModal";
import { useStepUp } from "@/components/admin/StepUp";
import { CONFIRM_WORDS } from "@/lib/admin/confirm-words";
import {
  bulkExtendManualAction,
  bulkResendConfirmationAction,
  gdprDeleteAction,
  gdprExportAction,
  purgeUnconfirmedAction,
  purgeUnconfirmedPreviewAction,
} from "@/lib/admin/ops-actions";
import { BULK_MAX, BULK_RESEND_MAX, EXTEND_DAYS, pickUserIds, type ExtendDays } from "@/lib/admin/ops-filters";
import type { ActionResult } from "@/lib/server/action";

export const BULK_FORM_ID = "bulk-form";

function errorOf(result: ActionResult<unknown>): string | null {
  return "error" in result && result.error ? result.error.message : null;
}

function selectedIds(): string[] {
  const form = document.getElementById(BULK_FORM_ID) as HTMLFormElement | null;
  if (!form) return [];
  return pickUserIds(new FormData(form).getAll("ids"), BULK_MAX);
}

/** Header checkbox: selects every row checkbox on the current page. */
export function BulkSelectAll({ label }: { label: string }) {
  return (
    <input
      type="checkbox"
      className="chk"
      aria-label={label}
      onChange={(e) => {
        const form = document.getElementById(BULK_FORM_ID) as HTMLFormElement | null;
        if (!form) return;
        for (const el of Array.from(form.elements)) {
          if (el instanceof HTMLInputElement && el.name === "ids") el.checked = e.currentTarget.checked;
        }
        form.dispatchEvent(new Event("change", { bubbles: true }));
      }}
    />
  );
}

type Mode = null | "resend" | "extend";

/**
 * Sticky bar for the selected rows. Row checkboxes live in the server table
 * and point at this form with form="bulk-form"; the browser groups them.
 */
export function BulkBar({ canPurge }: { canPurge: boolean }) {
  const router = useRouter();
  const run = useStepUp();
  const [count, setCount] = useState(0);
  const [mode, setMode] = useState<Mode>(null);
  const [reason, setReason] = useState("");
  const [days, setDays] = useState<ExtendDays>(30);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    const update = () => setCount(selectedIds().length);
    const form = document.getElementById(BULK_FORM_ID);
    update();
    // Row checkboxes are outside the <form> element; listen on the document.
    const onChange = (e: Event) => {
      const t = e.target;
      if (t === form || (t instanceof HTMLInputElement && t.getAttribute("form") === BULK_FORM_ID)) update();
    };
    document.addEventListener("change", onChange);
    return () => document.removeEventListener("change", onChange);
  }, []);

  function clearSelection() {
    const form = document.getElementById(BULK_FORM_ID) as HTMLFormElement | null;
    if (form) for (const el of Array.from(form.elements)) if (el instanceof HTMLInputElement && el.name === "ids") el.checked = false;
    setCount(0);
  }

  function submit() {
    const ids = selectedIds();
    if (!ids.length || reason.trim().length < 3) return;
    start(async () => {
      setMsg(null);
      if (mode === "resend") {
        const result = await bulkResendConfirmationAction({ userIds: ids, reason: reason.trim() });
        const err = errorOf(result);
        if (err) return setMsg({ ok: false, text: err });
        const d = (result as { data: { sent: number; failed: number; skipped: number } }).data;
        setMsg({ ok: d.failed === 0, text: `Poslato ${d.sent}${d.failed ? `, neuspešno ${d.failed} (limit slanja emailova?)` : ""}${d.skipped ? `, preskočeno ${d.skipped} (već potvrđeni)` : ""}.` });
      } else if (mode === "extend") {
        const result = await run(() => bulkExtendManualAction({ userIds: ids, days, reason: reason.trim() }));
        const err = errorOf(result);
        if (err) return setMsg({ ok: false, text: err });
        const d = (result as { data: { extended: number; skipped: number } }).data;
        setMsg({ ok: true, text: `Produženo ${d.extended}${d.skipped ? `, preskočeno ${d.skipped} (bez ručnog paketa sa rokom)` : ""}.` });
      }
      setMode(null);
      setReason("");
      clearSelection();
      router.refresh();
    });
  }

  return (
    <div className="bulk-bar" role="region" aria-label="Grupne akcije">
      <span className="sm">
        {count ? <b>Izabrano: {count}</b> : <span className="dim">Označi naloge u tabeli za grupne akcije (do {BULK_MAX}).</span>}
      </span>
      {mode ? (
        <>
          {mode === "extend" ? (
            <select className="select" aria-label="Produži za" value={days} onChange={(e) => setDays(Number(e.target.value) as ExtendDays)}>
              {EXTEND_DAYS.map((d) => (
                <option key={d} value={d}>
                  +{d} dana
                </option>
              ))}
            </select>
          ) : null}
          <input
            className="input grow"
            aria-label="Razlog"
            placeholder="Razlog (obavezan, ide u dnevnik)"
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
          />
          <button type="button" className="btn btn-o btn-sm" onClick={() => setMode(null)} disabled={pending}>
            Otkaži
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={pending || !count || reason.trim().length < 3 || (mode === "resend" && count > BULK_RESEND_MAX)}
            onClick={submit}
          >
            {mode === "resend" ? "Pošalji potvrde" : "Produži ručne pakete"}
          </button>
          {mode === "resend" && count > BULK_RESEND_MAX ? <span className="form-error xs">Najviše {BULK_RESEND_MAX} odjednom.</span> : null}
        </>
      ) : (
        <>
          <span className="grow" />
          <button type="button" className="btn btn-o btn-sm" disabled={!count} onClick={() => { setMsg(null); setMode("resend"); }}>
            <AdminIcon name="mail" />
            Ponovo pošalji potvrdu
          </button>
          <button type="button" className="btn btn-o btn-sm" disabled={!count} onClick={() => { setMsg(null); setMode("extend"); }}>
            <AdminIcon name="calendar" />
            Produži ručni paket
          </button>
          {canPurge ? <PurgeUnconfirmed /> : null}
        </>
      )}
      {msg ? (
        <span className={msg.ok ? "form-ok" : "form-error"} role="status">
          {msg.text}
        </span>
      ) : null}
    </div>
  );
}

function PurgeUnconfirmed() {
  const router = useRouter();
  const [count, setCount] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <>
      <button
        type="button"
        className="btn btn-danger-o btn-sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setMsg(null);
            const result = await purgeUnconfirmedPreviewAction();
            const err = errorOf(result);
            if (err) return setMsg(err);
            const n = (result as { data: { count: number } }).data.count;
            setCount(n);
            if (n === 0) setMsg("Nema nepotvrđenih naloga starijih od 30 dana.");
            else setOpen(true);
          })
        }
      >
        <AdminIcon name="ban" />
        Obriši nepotvrđene (30+ d)
      </button>
      {msg ? <span className="xs dim" role="status">{msg}</span> : null}
      {open && count ? (
        <ConfirmModal
          title={`Trajno obriši ${count > 500 ? "500 od " : ""}${count} nepotvrđenih naloga?`}
          bullets={[
            "Samo nalozi koji nikad nisu potvrdili email ni se prijavili, stariji od 30 dana.",
            "Preskaču se admini, nalozi sa pretplatom, ručnim paketom, Paddle kupcem ili članovima tima.",
            "Brisanje je trajno i ne može da se vrati. Upisuje se u dnevnik kao opasna akcija.",
            count > 500 ? "Odjednom se briše najviše 500; ponovi za ostatak." : "Briše se sve odjednom.",
          ]}
          word={CONFIRM_WORDS.purge}
          confirmLabel="Obriši naloge"
          adminsSafe={false}
          onConfirm={async ({ reason, confirmWord }) => {
            const result = await purgeUnconfirmedAction({ reason, confirmWord });
            const err = errorOf(result);
            if (!err) {
              const d = (result as { data: { deleted: number; remaining: number } }).data;
              setMsg(`Obrisano ${d.deleted}${d.remaining ? `, preostalo ${d.remaining}` : ""}.`);
            }
            return result;
          }}
          onClose={(done) => {
            setOpen(false);
            if (done) router.refresh();
          }}
        />
      ) : null}
    </>
  );
}

/** Owner only: GDPR export (JSON download) and permanent deletion. */
export function GdprActions({ userId, email, isAdmin, closeHref }: { userId: string; email: string | null; isAdmin: boolean; closeHref: string }) {
  const router = useRouter();
  const run = useStepUp();
  const [mode, setMode] = useState<null | "export" | "delete">(null);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  function exportData() {
    start(async () => {
      setMsg(null);
      const result = await run(() => gdprExportAction({ userId, reason: reason.trim() }));
      const err = errorOf(result);
      if (err) return setMsg({ ok: false, text: err });
      const { fileName, json } = (result as { data: { fileName: string; json: string } }).data;
      const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMsg({ ok: true, text: "Izvoz je preuzet i upisan u dnevnik." });
      setMode(null);
      setReason("");
    });
  }

  return (
    <div className="blk">
      <h3>GDPR</h3>
      <div className="ar" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn btn-o btn-sm" onClick={() => setMode(mode === "export" ? null : "export")}>
          <AdminIcon name="download" />
          Izvezi sve podatke
        </button>
        <button type="button" className="btn btn-danger-o btn-sm" disabled={isAdmin || !email} onClick={() => setMode("delete")} title={isAdmin ? "Admin nalog se ne briše ovde" : undefined}>
          <AdminIcon name="ban" />
          Trajno obriši nalog
        </button>
      </div>
      {mode === "export" ? (
        <div className="inline-reason">
          <textarea
            className="input"
            style={{ minHeight: 56 }}
            aria-label="Razlog izvoza"
            placeholder="Npr. zahtev korisnika od 12.01. (email)"
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
          />
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-o btn-sm" onClick={() => setMode(null)}>
              Otkaži
            </button>
            <button type="button" className="btn btn-primary btn-sm" disabled={pending || reason.trim().length < 3} onClick={exportData}>
              Preuzmi JSON
            </button>
          </div>
        </div>
      ) : null}
      {msg ? (
        <p className={msg.ok ? "form-ok" : "form-error"} role="status">
          {msg.text}
        </p>
      ) : null}
      {mode === "delete" && email ? (
        <ConfirmModal
          title="Trajno obrisati nalog?"
          bullets={[
            "Brišu se nalog, lokali, recepti, namirnice, tiketi i istorija prijava. Ne može da se vrati.",
            "Otvorene Paddle naplate se prvo otkazuju; Paddle čuva svoje račune po zakonu.",
            "U dnevniku ostaje samo ID, hash emaila i razlog, bez imena.",
            "Za potvrdu ukucaj email korisnika.",
          ]}
          word={email}
          confirmLabel="Obriši zauvek"
          adminsSafe={false}
          onConfirm={({ reason: r, confirmWord }) => gdprDeleteAction({ userId, reason: r, confirmWord })}
          onClose={(done) => {
            setMode(null);
            if (done) {
              router.push(closeHref);
              router.refresh();
            }
          }}
        />
      ) : null}
    </div>
  );
}
