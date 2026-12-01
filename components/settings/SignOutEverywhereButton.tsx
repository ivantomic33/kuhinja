"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { LogOut } from "lucide-react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { signOutEverywhereAction } from "@/lib/auth/actions";
import { clearClientUserState } from "@/lib/auth/clear-client-state";
import { settingsPagesSr } from "@/lib/i18n/settings-pages";

const copy = settingsPagesSr.nalog;

/** "Odjavi sa svih" → ConfirmSheet → clear offline caches → signOutEverywhereAction (scope global). */
export function SignOutEverywhereButton() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();

  async function confirm() {
    setLoading(true);
    setError(undefined);
    try {
      await clearClientUserState(queryClient, { preserveSession: true });
    } catch {
      // Still revoke the sessions even if a storage API fails.
    }
    try {
      const result = await signOutEverywhereAction();
      // Success redirects to /login; a returned value means it failed.
      if (result && !result.success) setError(result.message ?? copy.signOutAllError);
    } catch (err) {
      if (err && typeof err === "object" && "digest" in err) throw err;
      setError(copy.signOutAllError);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <PrimaryButton type="button" variant="outline" size="sm" leftIcon={<LogOut aria-hidden="true" />} onClick={() => { setError(undefined); setOpen(true); }}>
        {copy.signOutAll}
      </PrimaryButton>
      <ConfirmSheet
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={() => { void confirm(); }}
        title={copy.signOutAllTitle}
        description={copy.signOutAllBody}
        confirmLabel={copy.signOutAll}
        cancelLabel={copy.cancel}
        loading={loading}
        error={error}
        danger
      />
    </>
  );
}
