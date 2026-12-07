"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { useStepUp } from "@/components/admin/StepUp";
import { formatDateTime } from "@/lib/admin/format";
import { srAdmin } from "@/lib/i18n/sr-admin";
import type { ActionResult } from "@/lib/server/action";

const t = srAdmin.modal;

export type ConfirmPayload = { reason: string; confirmWord: string; hours: 1 | 6 | 24 };

/**
 * Dangerous-action modal (mockup shots 40/52): alertdialog, focus trap, Esc,
 * initial focus on “Otkaži”, reason required, exact type-in word. The server
 * re-validates the word, the reason, the role and step-up.
 */
export function ConfirmModal({
  title,
  bullets,
  word,
  confirmLabel,
  withHours = false,
  adminsSafe = true,
  tone = "danger",
  onConfirm,
  onClose,
}: {
  title: string;
  bullets: ReactNode[];
  word: string;
  confirmLabel: string | ((hours: string) => string);
  withHours?: boolean;
  adminsSafe?: boolean;
  /** "safe" = turning something back on: no type-in word, neutral button. */
  tone?: "danger" | "safe";
  onConfirm: (payload: ConfirmPayload) => Promise<ActionResult<unknown>>;
  onClose: (done: boolean) => void;
}) {
  const titleId = useId();
  const reasonId = useId();
  const wordId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<Element | null>(null);
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [hours, setHours] = useState<1 | 6 | 24>(24);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useStepUp();

  useEffect(() => {
    returnFocus.current = document.activeElement;
    cancelRef.current?.focus();
    return () => {
      (returnFocus.current as HTMLElement | null)?.focus?.();
    };
  }, []);

  const needsWord = tone === "danger" && word.length > 0;
  const valid = reason.trim().length >= 3 && (!needsWord || typed === word);
  const label = typeof confirmLabel === "function" ? confirmLabel(`${hours} h`) : confirmLabel;

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose(false);
      return;
    }
    if (event.key !== "Tab" || !dialogRef.current) return;
    const items = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>("button:not([disabled]), input, textarea, [href]"),
    );
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  async function submit() {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    const result = await run(() => onConfirm({ reason: reason.trim(), confirmWord: typed, hours }));
    setBusy(false);
    if ("error" in result && result.error) {
      setError(result.error.message);
      return;
    }
    onClose(true);
  }

  return (
    <div className="mwrap" onKeyDown={onKeyDown}>
      <div
        className="modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        ref={dialogRef}
        style={tone === "safe" ? { borderColor: "var(--border-strong)" } : undefined}
      >
        <div className="mh">
          <span className="ic" style={tone === "safe" ? { background: "var(--adm-soft)", color: "var(--adm-ink)" } : undefined}>
            <AdminIcon name={tone === "safe" ? "check" : "alert"} className="ico-5" />
          </span>
          <h2 id={titleId}>{title}</h2>
        </div>
        <div className="mb">
          <ul>
            {bullets.map((bullet, i) => (
              <li key={i}>{bullet}</li>
            ))}
          </ul>
          {withHours ? (
            <div className="fld">
              <span className="lb">{t.howLong}</span>
              <div className="durchips" role="group" aria-label={t.howLong}>
                {([1, 6, 24] as const).map((h) => (
                  <button key={h} type="button" aria-pressed={hours === h} onClick={() => setHours(h)}>
                    {h} h
                  </button>
                ))}
              </div>
              <span className="help">{t.resumes(formatDateTime(Date.now() + hours * 3_600_000).replace(" ", " u "))}</span>
            </div>
          ) : null}
          <div className="fld">
            <label htmlFor={reasonId}>
              {srAdmin.korisnici.reason} <span className="req">*</span>
            </label>
            <textarea
              id={reasonId}
              className="input"
              style={{ minHeight: 64 }}
              placeholder={srAdmin.korisnici.reasonPlaceholder}
              value={reason}
              maxLength={500}
              onChange={(e) => setReason(e.target.value)}
            />
            <span className="help">{srAdmin.korisnici.reasonHelp}</span>
          </div>
          {needsWord ? (
          <div className="fld">
            <label htmlFor={wordId}>
              {t.typeWord}
              <span className="cword">{word}</span>
            </label>
            <input
              id={wordId}
              className={`input ${typed === word ? "okw" : ""}`}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
          </div>
          ) : null}
          {adminsSafe ? (
            <div className="callout i">
              <AdminIcon name="shield" />
              <div>{t.adminsSafe}</div>
            </div>
          ) : null}
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
        <div className="mf">
          <button type="button" className="btn btn-o focus-ring" ref={cancelRef} onClick={() => onClose(false)}>
            {t.cancel}
          </button>
          <button type="button" className={tone === "safe" ? "btn btn-primary" : "btn btn-danger"} disabled={!valid || busy} onClick={() => void submit()}>
            {label}
          </button>
        </div>
      </div>
    </div>
  );
}
