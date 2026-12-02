import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { CalculatorDraftPreview } from "@/components/marketing/LandingCalculator";
import { getPublicSettings } from "@/lib/admin/settings";
import { isGoogleSignInEnabled } from "@/lib/auth/google-enabled";
import { checkoutReturnPath } from "@/lib/billing/checkout-intent";
import { isPilotRequestFlag } from "@/lib/billing/pilot";
import { sr } from "@/lib/i18n/sr";

export const metadata: Metadata = {
  title: sr.auth.signUp,
  description: sr.auth.registerMetaDescription,
  alternates: { canonical: "/register" },
  robots: { index: false, follow: false },
};

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function RegisterPage({ searchParams }: {
  searchParams: Promise<{ next?: string | string[]; pilot?: string | string[]; kalkulator?: string | string[] }>;
}) {
  const [params, googleEnabled, settings] = await Promise.all([searchParams, isGoogleSignInEnabled(), getPublicSettings()]);
  if (!settings.signupEnabled) {
    // Admin switch: registration closed. No sign-up form; login and invites keep working.
    return (
      <AuthShell title={sr.auth.signUp} subtitle={sr.auth.registerClosed}>
        <div role="status" className="rounded-xl border border-border bg-surface-2 p-4 text-sm text-text">
          {sr.auth.registerClosed}
        </div>
        <p className="mt-4 text-center text-sm text-text-2">
          {sr.auth.hasAccount}{" "}
          <Link href="/login" className="font-medium text-accent hover:text-accent-hover">
            {sr.auth.signIn}
          </Link>
        </p>
      </AuthShell>
    );
  }
  const next = checkoutReturnPath(params.next);
  const pilot = isPilotRequestFlag(firstParam(params.pilot));
  return (
    <AuthShell title={sr.auth.signUp} subtitle={sr.auth.registerHint}>
      {firstParam(params.kalkulator) === "1" ? <CalculatorDraftPreview /> : null}
      <RegisterForm checkout={next} pilot={pilot} googleEnabled={googleEnabled} />
    </AuthShell>
  );
}
