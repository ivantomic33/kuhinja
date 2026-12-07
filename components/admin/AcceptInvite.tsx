"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { acceptInviteAction } from "@/lib/admin/actions";
import { srAdmin } from "@/lib/i18n/sr-admin";

const t = srAdmin.invite;

export function AcceptInvite({ token }: { token: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        className="btn btn-primary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const result = await acceptInviteAction({ token });
            if ("error" in result && result.error) setError(t.invalid);
            else router.replace("/admin/2fa");
          })
        }
      >
        {t.accept}
      </button>
    </>
  );
}
