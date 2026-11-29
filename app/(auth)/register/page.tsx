import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { RegisterForm } from "@/components/auth/RegisterForm";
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
  searchParams: Promise<{ next?: string | string[]; pilot?: string | string[] }>;
}) {
  const [params, googleEnabled] = await Promise.all([searchParams, isGoogleSignInEnabled()]);
  const next = checkoutReturnPath(params.next);
  const pilot = isPilotRequestFlag(firstParam(params.pilot));
  return (
    <AuthShell title={sr.auth.signUp} subtitle={sr.auth.registerHint}>
      <RegisterForm checkout={next} pilot={pilot} googleEnabled={googleEnabled} />
    </AuthShell>
  );
}
