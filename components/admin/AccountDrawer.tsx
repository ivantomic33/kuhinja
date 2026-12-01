"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { ConfirmModal } from "@/components/admin/ConfirmModal";
import { useStepUp } from "@/components/admin/StepUp";
import {
  addNoteAction,
  grantManualAction,
  liftSuspensionAction,
  resendConfirmationAction,
  sendPasswordResetAction,
  suspendAccountAction,
} from "@/lib/admin/actions";
import { CONFIRM_WORDS } from "@/lib/admin/confirm-words";
import { belgradeLocalToIso, formatNumericDate } from "@/lib/admin/format";
import { isDowngradeFromPaddle, manualEndsAt, type ManualDuration } from "@/lib/admin/manual-plan";
import { sr } from "@/lib/i18n/sr";
import type { ActionResult } from "@/lib/server/action";

const k = sr.admin.korisnici;
const PLANS = [
  ["free", "Free", 0],
  ["starter", "Starter", 990],
  ["pro", "Pro", 1990],
  ["team", "Team", 3990],
  ["business", "Business", 5990],
] as const;
const DURATIONS: ManualDuration[] = ["30d", "1y", "none", "date"];

function errorOf(result: ActionResult<unknown>): string | null {
  return "error" in result && result.error ? result.error.message : null;
}

/** Manual plan form (shot 50). Server re-validates role, step-up, overlap and dates. */
export function ManualPlanForm({
  userId,
  closeHref,
  paddle,
  currentManual,
  before,
  after,
}: {
  userId: string;
  closeHref: string;
  before: ReactNode;
  after: ReactNode;
  paddle: { plan: string; price: number; nextBilling: string | null } | null;
  currentManual: string | null;
}) {
  const router = useRouter();
  const run = useStepUp();
  const [plan, setPlan] = useState<string>(currentManual ?? "business");
  const [duration, setDuration] = useState<ManualDuration>("30d");
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const label = PLANS.find((p) => p[0] === plan)?.[1] ?? "Free";
  const dateIso = date ? belgradeLocalToIso(`${date}T23:59`) : null;
  const ends = plan === "free" ? null : manualEndsAt(duration, dateIso);
  const target = paddle ? k.paddlePlan(PLANS.find((p) => p[0] === paddle.plan)?.[1] ?? paddle.plan) : "Free";
  const submitText =
    plan === "free" ? k.submitFree : ends && ends !== "invalid" ? k.submitUntil(label, formatNumericDate(ends)) : k.submitForever(label);
  const valid = reason.trim().length >= 3 && ends !== "invalid";

  function submit() {
    setError(null);
    start(async () => {
      const result = await run(() =>
        grantManualAction({ userId, plan, duration, date: duration === "date" ? dateIso : null, reason: reason.trim() }),
      );
      const message = errorOf(result);
      if (message) {
        setError(message);
        return;
      }
      router.push(closeHref);
      router.refresh();
    });
  }

  return (
    <>
      <div className="db">
      {before}
      <div className="blk" style={{ borderColor: "var(--adm-line)" }}>
        <h3 style={{ color: "var(--adm-ink)" }}>{k.manualTitle}</h3>
        <div style={{ padding: "12px 14px 14px", display: "flex", flexDirection: "column", gap: 14 }}>
          <fieldset className="fld" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="lb">{k.plan}</legend>
            <div className="planpick">
              {PLANS.map(([key, name, price]) => (
                <label key={key} className={plan === key ? "on" : ""}>
                  <input type="radio" name="plan" value={key} checked={plan === key} onChange={() => setPlan(key)} />
                  {name}
                  <small>{new Intl.NumberFormat("de-DE").format(price)} din</small>
                </label>
              ))}
            </div>
          </fieldset>
          {plan === "free" ? (
            <p className="help xs dim">{k.freeRevoke}</p>
          ) : (
            <fieldset className="fld" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="lb">{k.duration}</legend>
              <div className="dur">
                {DURATIONS.map((d) => (
                  <label key={d} className={duration === d ? "on" : ""}>
                    <input type="radio" name="duration" value={d} checked={duration === d} onChange={() => setDuration(d)} />
                    <span className="radio" />
                    {k.durations[d]}
                  </label>
                ))}
              </div>
              {duration === "date" ? (
                <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label={k.dateLabel} />
              ) : null}
              <span className="help">{k.afterExpiry(target)}</span>
            </fieldset>
          )}
          <div className="fld">
            <label htmlFor="grant-reason">
              {k.reason} <span className="req">*</span>
            </label>
            <textarea
              id="grant-reason"
              className="input"
              value={reason}
              maxLength={500}
              placeholder={k.reasonPlaceholder}
              onChange={(e) => setReason(e.target.value)}
            />
            <span className="help">{k.reasonHelp}</span>
          </div>
          {paddle ? (
            <div className="callout w">
              <AdminIcon name="alert" />
              <div>
                <b>{k.paddleWarn(PLANS.find((p) => p[0] === paddle.plan)?.[1] ?? paddle.plan, new Intl.NumberFormat("de-DE").format(paddle.price), "")[0]}</b>
                {k.paddleWarn("", "", paddle.nextBilling ? formatNumericDate(paddle.nextBilling) : "—")[1]}
              </div>
            </div>
          ) : null}
          {paddle && plan !== "free" && isDowngradeFromPaddle(plan, paddle.plan) ? (
            <div className="callout w">
              <AdminIcon name="alert" />
              <div>{k.downgradeWarn}</div>
            </div>
          ) : null}
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </div>
      {after}
      </div>
      <div className="df">
        <Link className="btn btn-o" href={closeHref}>
          {k.cancel}
        </Link>
        <button type="button" className="btn btn-primary" disabled={!valid || pending} onClick={submit}>
          {submitText}
        </button>
      </div>
    </>
  );
}

function InlineReasonAction({
  label,
  icon,
  disabled,
  onRun,
}: {
  label: string;
  icon: "key" | "mail";
  disabled?: boolean;
  onRun: (reason: string) => Promise<ActionResult<unknown>>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  if (!open) {
    return (
      <>
        <button type="button" className="btn btn-o btn-sm" disabled={disabled} onClick={() => setOpen(true)}>
          <AdminIcon name={icon} />
          {label}
        </button>
        {msg ? <span className={msg.ok ? "form-ok" : "form-error"} role="status">{msg.text}</span> : null}
      </>
    );
  }
  return (
    <div className="inline-reason">
      <textarea
        className="input"
        style={{ minHeight: 56 }}
        aria-label={k.reason}
        placeholder={k.reasonPlaceholder}
        value={reason}
        maxLength={500}
        onChange={(e) => setReason(e.target.value)}
      />
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button type="button" className="btn btn-o btn-sm" onClick={() => setOpen(false)}>
          {k.cancel}
        </button>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={pending || reason.trim().length < 3}
          onClick={() =>
            start(async () => {
              const result = await onRun(reason.trim());
              const message = errorOf(result);
              setMsg(message ? { ok: false, text: message } : { ok: true, text: k.done });
              if (!message) {
                setOpen(false);
                setReason("");
              }
            })
          }
        >
          {label}
        </button>
      </div>
      {msg && !msg.ok ? <p className="form-error" role="alert">{msg.text}</p> : null}
    </div>
  );
}

export function AccountActions({
  userId,
  email,
  name,
  venue,
  confirmed,
  confirmationSentText,
  suspended,
  suspendedText,
  members,
  isTargetAdmin,
}: {
  userId: string;
  email: string | null;
  name: string;
  venue: string;
  confirmed: boolean;
  confirmationSentText: string | null;
  suspended: boolean;
  suspendedText: string | null;
  members: number;
  isTargetAdmin: boolean;
}) {
  const router = useRouter();
  const [modal, setModal] = useState<"suspend" | "lift" | null>(null);
  const m = sr.admin.modal.suspend;
  const membersLine = m.members(venue);
  return (
    <div className="blk acts-l">
      <h3>{k.account}</h3>
      <div className="ar">
        <div className="t">
          <b>{k.reset}</b>
          <small>{k.resetSub(email ?? "—")}</small>
        </div>
        <InlineReasonAction label={k.resetBtn} icon="key" disabled={!email} onRun={(reason) => sendPasswordResetAction({ userId, reason })} />
      </div>
      <div className="ar">
        <div className="t">
          <b>{k.resend}</b>
          <small>{confirmed ? k.resendConfirmed : confirmationSentText ?? k.notConfirmed}</small>
        </div>
        <InlineReasonAction label={k.resendBtn} icon="mail" disabled={confirmed} onRun={(reason) => resendConfirmationAction({ userId, reason })} />
      </div>
      <div className="ar">
        <div className="t">
          <b>{suspended ? k.lift : k.suspend}</b>
          <small>{suspended ? suspendedText ?? k.liftSub : k.suspendSub}</small>
        </div>
        {suspended ? (
          <button type="button" className="btn btn-o btn-sm" onClick={() => setModal("lift")}>
            <AdminIcon name="check" />
            {k.lift}
          </button>
        ) : (
          <button type="button" className="btn btn-danger-o btn-sm" disabled={isTargetAdmin} onClick={() => setModal("suspend")}>
            <AdminIcon name="ban" />
            {k.suspendBtn}
          </button>
        )}
      </div>
      {modal === "suspend" ? (
        <ConfirmModal
          title={m.title(name)}
          bullets={[
            <>
              {membersLine[0]}
              <b>{membersLine[1]}</b>
              {membersLine[2]}
              {members > 1 ? ` (${members})` : ""}
            </>,
            m.data,
          ]}
          word={CONFIRM_WORDS.suspend}
          confirmLabel={m.confirm}
          onConfirm={({ reason, confirmWord }) => suspendAccountAction({ userId, reason, confirmWord })}
          onClose={(done) => {
            setModal(null);
            if (done) router.refresh();
          }}
        />
      ) : null}
      {modal === "lift" ? (
        <ConfirmModal
          title={k.lift}
          bullets={[k.liftSub]}
          word=""
          tone="safe"
          adminsSafe={false}
          confirmLabel={k.lift}
          onConfirm={({ reason }) => liftSuspensionAction({ userId, reason })}
          onClose={(done) => {
            setModal(null);
            if (done) router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

export function NoteForm({ userId }: { userId: string }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <textarea
        className="input"
        placeholder={k.notePlaceholder}
        style={{ minHeight: 60 }}
        aria-label={k.notePlaceholder}
        value={body}
        maxLength={2000}
        onChange={(e) => setBody(e.target.value)}
      />
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button
          type="button"
          className="btn btn-o btn-sm"
          disabled={pending || body.trim().length === 0}
          onClick={() =>
            start(async () => {
              const result = await addNoteAction({ userId, body: body.trim() });
              const message = errorOf(result);
              setError(message);
              if (!message) {
                setBody("");
                router.refresh();
              }
            })
          }
        >
          {k.noteAdd}
        </button>
      </div>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </>
  );
}
