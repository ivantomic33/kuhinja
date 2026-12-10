import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Calendar, Wrench } from "lucide-react";
import { LogoMark } from "@/components/brand/LogoMark";
import { getRequestGate } from "@/lib/admin/gate";
import { formatNumericDate, formatTime } from "@/lib/admin/format";
import { getPublicSettings } from "@/lib/admin/settings";
import { signOutAction } from "@/lib/auth/actions";
import { APP_NAME } from "@/lib/config/app";
import * as sr from "@/lib/i18n/sr";
import { createClient, getServerUser } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: sr.maintenance.defaultTitle,
  robots: { index: false, follow: false },
};

export default async function MaintenancePage() {
  const [user, settings] = await Promise.all([getServerUser(), getPublicSettings()]);
  const gate = user ? await getRequestGate(await createClient()) : null;
  const suspended = gate?.suspended === true;
  const maintenance = settings.maintenance.enabled || gate?.maintenance;
  const returnPath = user ? "/dashboard" : "/";
  if (!suspended && (gate?.isAdmin || !maintenance)) redirect(returnPath);

  const title = suspended ? sr.maintenance.suspendedTitle : settings.maintenance.title || sr.maintenance.defaultTitle;
  const message = suspended ? sr.maintenance.suspendedBody : settings.maintenance.message || sr.maintenance.defaultMessage;
  const eta = !suspended && settings.maintenance.eta ? sr.maintenance.eta(formatTime(settings.maintenance.eta), formatNumericDate(settings.maintenance.eta)) : null;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-6 py-16 text-center text-text">
      <p className="mb-10 inline-flex items-center gap-2 text-lg font-semibold tracking-tight">
        <LogoMark className="size-8" />
        {APP_NAME}
      </p>
      <span aria-hidden="true" className="mb-5 inline-flex size-14 items-center justify-center rounded-2xl border border-border bg-surface-2 text-accent">
        <Wrench className="size-6" />
      </span>
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-3 max-w-md text-text-2">{message}</p>
      {eta ? (
        <p className="mt-6 inline-flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-sm text-text-2">
          <Calendar className="size-4" aria-hidden="true" />
          <span>
            {eta[0]}
            <b className="text-text">{eta[1]}</b>
            {eta[2]}
          </span>
        </p>
      ) : null}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {!suspended ? (
          <form action={returnPath}>
            <button type="submit" className="focus-ring inline-flex min-h-11 items-center rounded-lg bg-accent px-5 font-semibold text-accent-ink hover:bg-accent-hover">
              {sr.maintenance.retry}
            </button>
          </form>
        ) : null}
        {user ? (
          <form action={signOutAction}>
            <button type="submit" className="focus-ring inline-flex min-h-11 items-center rounded-lg border border-border px-5 text-text-2 hover:bg-surface-2 hover:text-text">
              {sr.maintenance.signOut}
            </button>
          </form>
        ) : null}
      </div>
    </main>
  );
}
