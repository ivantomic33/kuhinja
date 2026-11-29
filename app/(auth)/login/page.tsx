import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";
import { FormSkeleton } from "@/components/ui/RouteStates";
import { isGoogleSignInEnabled } from "@/lib/auth/google-enabled";
import { sr } from "@/lib/i18n/sr";

export const metadata: Metadata = {
  title: sr.auth.signIn,
  description: sr.auth.loginMetaDescription,
  alternates: { canonical: "/login" },
  robots: { index: false, follow: false },
};

export default async function LoginPage() {
  const googleEnabled = await isGoogleSignInEnabled();
  return (
    <AuthShell title={sr.auth.signIn} subtitle={sr.auth.loginHint}>
      <Suspense
        fallback={
          <FormSkeleton fields={2} />
        }
      >
        <LoginForm googleEnabled={googleEnabled} />
      </Suspense>
    </AuthShell>
  );
}
