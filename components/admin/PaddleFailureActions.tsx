"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { useStepUp } from "@/components/admin/StepUp";
import { dismissPaddleEventAction, retryPaddleEventAction } from "@/lib/admin/insight-actions";
import type { ActionResult } from "@/lib/server/action";

function errorOf(result: ActionResult<unknown>): string | null {
  return "error" in result && result.error ? result.error.message : null;
}

/** Row actions for an unprocessed Paddle webhook: re-sync from Paddle, or dismiss with a reason. */
export function PaddleFailureActions({ eventId, canRetry }: { eventId: string; canRetry: boolean }) {
  const router = useRouter();
  const run = useStepUp();
  const [pending, start] = useTransition();
  const [dismissing, setDismissing] = useState(false);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function retry() {
    start(async () => {
      setMsg(null);
      const result = await run(() => retryPaddleEventAction({ eventId }));
      const err = errorOf(result);
      if (err) return setMsg({ ok: false, text: err });
      setMsg({ ok: true, text: "Pretplata je ponovo učitana iz Paddle-a." });
      router.refresh();
    });
  }

  function dismiss() {
    start(async () => {
      setMsg(null);
      const result = await run(() => dismissPaddleEventAction({ eventId, reason: reason.trim() }));
      const err = errorOf(result);
      if (err) return setMsg({ ok: false, text: err });
      setDismissing(false);
      setReason("");
      router.refresh();
    });
  }

  return (
    <div style={{ display: "grid", gap: 6, justifyItems: "end" }}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={pending || !canRetry}
          title={canRetry ? "Učitaj trenutno stanje pretplate iz Paddle-a i upiši ga" : "Događaj nema ID pretplate"}
          onClick={retry}
        >
          <AdminIcon name="wrench" />
          {pending && !dismissing ? "Obrađujem…" : "Ponovo obradi"}
        </button>
        <button type="button" className="btn btn-o btn-sm" disabled={pending} onClick={() => setDismissing((v) => !v)}>
          Zanemari
        </button>
      </div>
      {dismissing ? (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
          <input
            className="input inline-reason"
            aria-label="Razlog za zanemarivanje"
            placeholder="Razlog (npr. test događaj)"
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <button type="button" className="btn btn-danger-o btn-sm" disabled={pending || reason.trim().length < 3} onClick={dismiss}>
            Potvrdi
          </button>
        </div>
      ) : null}
      {msg ? (
        <p className={msg.ok ? "form-ok" : "form-error"} role={msg.ok ? "status" : "alert"} style={{ margin: 0 }}>
          {msg.text}
        </p>
      ) : null}
    </div>
  );
}
