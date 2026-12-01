"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { ConfirmModal } from "@/components/admin/ConfirmModal";
import { useStepUp } from "@/components/admin/StepUp";
import { setAccessAction, setMaintenanceAction } from "@/lib/admin/actions";
import { CONFIRM_WORDS } from "@/lib/admin/confirm-words";
import { formatTime } from "@/lib/admin/format";
import { sr } from "@/lib/i18n/sr";

const m = sr.admin.modal;
type SwitchKey = "login" | "signup" | "confirmation" | "maintenance";

function Bullet({ parts }: { parts: readonly (string | ((...args: string[]) => string))[] }) {
  const [bold, rest] = parts as [string, string];
  return (
    <>
      {bold ? <b>{bold}</b> : null}
      {rest}
    </>
  );
}

/** “Uključi odmah” for the temporary confirmation-off state (owner; server re-checks). */
export function TurnOnConfirmationButton({ className = "btn btn-sm" }: { className?: string }) {
  const router = useRouter();
  const run = useStepUp();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await run(() =>
              setAccessAction({ key: "confirmation", enabled: true, reason: sr.admin.pristup.turnOnReason }),
            );
            if ("error" in result && result.error) setError(result.error.message);
            else router.refresh();
          })
        }
      >
        {sr.admin.ybar.turnOn}
      </button>
      {error ? (
        <span className="form-error" role="alert">
          {error}
        </span>
      ) : null}
    </>
  );
}

/**
 * One row in the danger zone: state text + switch. Moving a switch into the
 * dangerous state opens the type-in confirmation; moving it back asks only
 * for a reason. All checks are repeated on the server.
 */
export function DangerSwitchRow({
  switchKey,
  name,
  text,
  on,
  extra,
  canEdit,
  userCount,
  autoOffAt,
}: {
  switchKey: SwitchKey;
  name: string;
  text: string;
  on: boolean;
  extra?: ReactNode;
  canEdit: boolean;
  userCount?: number;
  autoOffAt?: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const isMaint = switchKey === "maintenance";
  // "good" state: login/signup/confirmation on, maintenance off.
  const good = isMaint ? !on : on;
  const goingDangerous = good;

  const state = isMaint ? (
    <span className={`state ${on ? "off" : "ok"}`}>
      <i />
      {on ? sr.admin.pregled.mOn : sr.admin.pregled.mOff}
    </span>
  ) : switchKey === "confirmation" && !on ? (
    <span className="state tmp">
      <i />
      {sr.admin.pregled.tmpOff}
    </span>
  ) : (
    <span className={`state ${on ? "ok" : "off"}`}>
      <i />
      {on ? sr.admin.pregled.on : sr.admin.pregled.off}
    </span>
  );

  function modalProps() {
    if (!goingDangerous) {
      return {
        title: sr.admin.pristup.turnOnTitle(name),
        bullets: [isMaint ? sr.admin.odrzavanje.turnOff : sr.admin.pristup.turnOn + ": " + name],
        word: "",
        confirmLabel: isMaint ? sr.admin.odrzavanje.turnOff : sr.admin.pristup.turnOn,
        tone: "safe" as const,
        adminsSafe: false,
      };
    }
    if (switchKey === "login") {
      return { title: m.login.title, bullets: m.login.bullets.map((b, i) => <Bullet key={i} parts={b} />), word: CONFIRM_WORDS.login, confirmLabel: m.login.confirm };
    }
    if (switchKey === "signup") {
      return { title: m.signup.title, bullets: m.signup.bullets.map((b, i) => <Bullet key={i} parts={b} />), word: CONFIRM_WORDS.signup, confirmLabel: m.signup.confirm };
    }
    if (switchKey === "confirmation") {
      return {
        title: m.confirmation.title,
        bullets: m.confirmation.bullets.map((b, i) => <Bullet key={i} parts={b} />),
        word: CONFIRM_WORDS.confirmation,
        confirmLabel: m.confirmation.confirm,
        withHours: true,
      };
    }
    const users = m.maintenance.users(new Intl.NumberFormat("de-DE").format(userCount ?? 0));
    return {
      title: m.maintenance.title,
      bullets: [
        <Bullet key="u" parts={users} />,
        m.maintenance.unsaved,
        autoOffAt ? m.maintenance.autoOff(formatTime(autoOffAt)) : sr.admin.odrzavanje.autoOffMissing,
      ],
      word: CONFIRM_WORDS.maintenance,
      confirmLabel: m.maintenance.confirm,
    };
  }

  return (
    <div className="sr">
      <div className="t">
        <b>{name}</b>
        <p>{text}</p>
        {extra}
        {notice ? (
          <p className="form-ok" role="status">
            {notice}
          </p>
        ) : null}
      </div>
      <div className="st">{state}</div>
      <button
        type="button"
        className={`sw-btn ${isMaint ? "maint" : "bad"}`}
        role="switch"
        aria-checked={on}
        aria-label={name}
        disabled={!canEdit}
        onClick={() => setOpen(true)}
      >
        <span className="tg" />
      </button>
      {open ? (
        <ConfirmModal
          {...modalProps()}
          onConfirm={({ reason, confirmWord, hours }) =>
            isMaint
              ? setMaintenanceAction({ enabled: !on, reason, confirmWord: goingDangerous ? confirmWord : null })
              : setAccessAction({
                  key: switchKey,
                  enabled: !on,
                  reason,
                  hours: switchKey === "confirmation" && goingDangerous ? hours : null,
                  confirmWord: goingDangerous ? confirmWord : null,
                })
          }
          onClose={(done) => {
            setOpen(false);
            if (done) {
              setNotice(sr.admin.korisnici.done);
              router.refresh();
            }
          }}
        />
      ) : null}
    </div>
  );
}
