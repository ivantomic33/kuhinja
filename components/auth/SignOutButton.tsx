"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { clearClientUserState } from "@/lib/auth/clear-client-state";
import { signOutAction } from "@/lib/auth/actions";
import * as sr from "@/lib/i18n/sr";

export function SignOutButton({
  label = sr.auth.signOut,
  variant = "ghost",
  compact = false,
}: { label?: string; variant?: "ghost" | "secondary" | "outline"; compact?: boolean } = {}) {
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);

  async function handleSignOut() {
    setLoading(true);
    try {
      // Wipe caches / IDB / React Query before cookies redirect away.
      await clearClientUserState(queryClient, { preserveSession: true });
    } catch {
      // Still sign out even if a storage API fails.
    }
    await signOutAction();
  }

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
