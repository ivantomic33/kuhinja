"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { queueAccountDeletionNotice } from "@/components/auth/AccountDeletionNotice";
import { AuthField } from "@/components/auth/AuthField";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Trash2 } from "lucide-react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { authErrorMessage } from "@/lib/auth/errors";
import { clearClientUserState } from "@/lib/auth/clear-client-state";
import * as sr from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";

type DeleteAccountBody = {
  success?: boolean;
  error?: string;
};

export function DeleteAccountButton({ showHint = true }: { showHint?: boolean } = {}) {
  const queryClient = useQueryClient();
  const confirmId = useId();
  const passwordId = useId();
  const hintId = `${confirmId}-hint`;
  const errorId = `${confirmId}-error`;
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [confirmWord, setConfirmWord] = useState("");
  const [password, setPassword] = useState("");

  const canDelete =
    confirmWord === sr.settings.deleteConfirmWord &&
    password.length > 0 &&
    !needsSignIn;

  function openConfirm() {
    if (loading) return;
    setError(undefined);
    setNeedsSignIn(false);
    setConfirmWord("");
    setPassword("");
    setConfirmOpen(true);
  }

  function closeConfirm() {
    if (loading) return;
    setConfirmOpen(false);
    setConfirmWord("");
    setPassword("");
  }

  async function confirmDelete() {
    if (loading || !canDelete) return;

    setLoading(true);
    setError(undefined);

    try {
      const supabase = (await import("@/lib/supabase/client")).createClient();
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();
      const email = user?.email?.trim();

      if (userError || !email) {
        setNeedsSignIn(true);
        setError(sr.auth.deleteAccountSignIn);
        return;
      }

      // Fresh password sign-in creates a new session (required within 5 minutes).
      const { data: reauth, error: reauthError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (reauthError) {
        setError(authErrorMessage(reauthError.message));
        return;
      }

      if (!reauth.session || reauth.user?.id !== user?.id) {
        setNeedsSignIn(true);
        setError(sr.auth.deleteAccountSignIn);
        return;
      }

      const response = await fetch("/api/account/delete", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${reauth.session.access_token}`,
        },
        body: JSON.stringify({ confirmation: confirmWord }),
      });
      const data: DeleteAccountBody | null = await response.json().catch(() => null);
      const code = data?.error;

      if (
        response.status === 401 ||
        code === "UNAUTHORIZED" ||
        code === "RECENT_SIGN_IN_REQUIRED"
      ) {
        setNeedsSignIn(true);
        setError(sr.auth.deleteAccountSignIn);
        return;
      }

      if (code === "BILLING_BUSY") {
        setError(sr.auth.errors.deleteBusy);
        return;
      }

      if (code === "MFA_REQUIRED") {
        setError(sr.auth.errors.deleteMfaRequired);
        return;
      }

      if (code === "BILLING_CANCEL_FAILED") {
        setError(sr.auth.errors.deleteBillingFailed);
        return;
      }

      if (!response.ok || data?.success !== true) {
        setError(sr.auth.errors.deleteFailed);
        return;
      }

      await clearClientUserState(queryClient);
      queueAccountDeletionNotice();
      window.location.replace("/login");
    } catch {
      setError(sr.auth.errors.deleteFailed);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {showHint ? <p className="text-sm text-muted">{sr.auth.deleteAccountHint}</p> : null}
      <div className="max-w-xs">
        <PrimaryButton
          type="button"
          variant="outline-danger"
          size="sm"
          leftIcon={<Trash2 aria-hidden="true" />}
          loading={loading}
          onClick={openConfirm}
        >
          {sr.auth.deleteAccount}
        </PrimaryButton>
      </div>
      <BottomSheet
        open={confirmOpen}
        onClose={closeConfirm}
        title={sr.auth.deleteAccount}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <PrimaryButton
              type="button"
              variant="ghost"
              disabled={loading}
              onClick={closeConfirm}
            >
              {sr.common.cancel}
            </PrimaryButton>
            <PrimaryButton
              type="button"
              variant="danger"
              loading={loading}
              disabled={!canDelete}
              aria-describedby={needsSignIn ? errorId : hintId}
              onClick={() => {
                void confirmDelete();
              }}
            >
              {sr.common.delete}
            </PrimaryButton>
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-base text-muted">{sr.auth.deleteAccountConfirm}</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-text">
            {sr.auth.deleteAccountData.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p id={hintId} className="text-sm text-muted">
            {sr.settings.deleteConfirmHint}
          </p>
          <label htmlFor={confirmId} className="flex flex-col gap-1">
            <span className="text-sm font-medium text-text">
              {sr.settings.deleteConfirmWord}
            </span>
            <input
              id={confirmId}
              aria-describedby={hintId}
              value={confirmWord}
              onChange={(e) => setConfirmWord(e.target.value)}
              placeholder={sr.settings.deleteConfirmPlaceholder}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              disabled={loading || needsSignIn}
              className={cn(
                "min-h-11 w-full rounded-[var(--radius-md)] border border-border bg-surface-2 px-3",
                "text-base text-text outline-none",
                "focus-visible:ring-2 focus-visible:ring-accent"
              )}
            />
          </label>
          <AuthField
            id={passwordId}
            label={sr.auth.deleteAccountPassword}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            disabled={loading || needsSignIn}
            placeholder={sr.auth.deleteAccountPasswordHint}
          />
          {error ? (
            <p id={errorId} role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}
          {needsSignIn ? <SignOutButton /> : null}
        </div>
      </BottomSheet>
    </div>
  );
}
