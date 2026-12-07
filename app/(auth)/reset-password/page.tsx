import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { isFreshRecoverySession } from "@/lib/auth/recovery";
import * as sr from "@/lib/i18n/sr";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: sr.auth.resetPassword,
  robots: { index: false, follow: false },
};

export default async function ResetPasswordPage() {
  // UI hint only; resetPasswordAction enforces the same rule.
  const fromRecoveryLink = await isFreshRecoverySession(await createClient());
  return (
    <AuthShell
      title={sr.auth.resetPassword}
      subtitle={sr.auth.resetPasswordHint}
    >
      <ResetPasswordForm requireCurrentPassword={!fromRecoveryLink} />
    </AuthShell>
  );
}
