"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { confirmTableReservation } from "@/lib/floor/reservation-actions";
import { PrimaryButton } from "@/components/ui/PrimaryButton";

/** A button, not an auto-confirm on load: mail scanners prefetch links but do not press buttons. */
export function ConfirmReservation({ token }: { token: string }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  if (result) {
    return (
      <div className="grid gap-4">
        <p role="status" className={result.ok ? "text-success" : "text-danger-text"}>{result.text}</p>
        <Link href="/rezervacije" className="text-accent underline underline-offset-4">Nazad na rezervacije</Link>
      </div>
    );
  }

  return (
    <PrimaryButton
      loading={pending}
      onClick={() => start(async () => {
        const r = await confirmTableReservation(token);
        setResult("error" in r
          ? { ok: false, text: r.error.message }
          : { ok: true, text: "Rezervacija je potvrđena. Lokal će ti javiti emailom kad je prihvati." });
      })}
    >
      Potvrdi rezervaciju
    </PrimaryButton>
  );
}
