import type { Metadata } from "next";
import { AccountDeletionNotice } from "@/components/auth/AccountDeletionNotice";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";
import { isGoogleSignInEnabled } from "@/lib/auth/google-enabled";
import * as sr from "@/lib/i18n/sr";

export const metadata: Metadata = {
  title: sr.auth.signIn,
  description: sr.auth.loginMetaDescription,
  alternates: { canonical: "/login" },
  robots: { index: false, follow: false },
};

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<{ next?: string | string[]; consent?: string | string[]; callback?: string | string[]; blocked?: string | string[] }>;
}) {
  const [params, googleEnabled] = await Promise.all([searchParams, isGoogleSignInEnabled()]);
  return (
    <AuthShell title={sr.auth.signIn} subtitle={sr.auth.loginHint}>
      <AccountDeletionNotice />
      <LoginForm
        googleEnabled={googleEnabled}
        next={firstParam(params.next)}
        consent={firstParam(params.consent)}
        callback={firstParam(params.callback)}
        blocked={firstParam(params.blocked)}
      />
    </AuthShell>
  );
}
