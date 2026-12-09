"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { clearClientUserState } from "@/lib/auth/clear-client-state";
import { signOutAction } from "@/lib/auth/actions";
import * as sr from "@/lib/i18n/sr";

/** Clears client caches, then signs out (server action redirects). Shared by the button and the account menu. */
export function useSignOut() {
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);
  async function signOut() {
    setLoading(true);
    try {
      // Wipe caches / IDB / React Query before cookies redirect away.
      await clearClientUserState(queryClient, { preserveSession: true });
    } catch {
      // Still sign out even if a storage API fails.
    }
    await signOutAction();
  }
  return { loading, signOut };
}

export function SignOutButton({
  label = sr.auth.signOut,
  variant = "ghost",
  compact = false,
}: { label?: string; variant?: "ghost" | "secondary" | "outline"; compact?: boolean } = {}) {
  const { loading, signOut: handleSignOut } = useSignOut();

  return (
    <PrimaryButton
      type="button"
      variant={variant}
      fullWidth={!compact}
      size={compact ? "sm" : undefined}
      leftIcon={compact ? <LogOut aria-hidden="true" /> : undefined}
      loading={loading}
      onClick={handleSignOut}
    >
      {label}
    </PrimaryButton>
  );
}
