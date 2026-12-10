import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { MfaChallengeForm } from "@/components/auth/MfaChallengeForm";
import * as sr from "@/lib/i18n/sr";

export const metadata: Metadata = {
  title: sr.auth.mfa.title,
  robots: { index: false, follow: false },
};

export default async function MfaChallengePage({ searchParams }: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await searchParams;
  return (
    <AuthShell title={sr.auth.mfa.title}>
      <MfaChallengeForm next={Array.isArray(next) ? next[0] : next} />
    </AuthShell>
  );
}
