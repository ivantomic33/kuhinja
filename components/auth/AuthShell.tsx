import type { ReactNode } from "react";
import Link from "next/link";
import { Check, ChefHat } from "lucide-react";
import { LogoMark } from "@/components/brand/LogoMark";
import { SiteFooterLinks } from "@/components/legal/SiteFooterLinks";
import { PortionTicket } from "@/components/marketing/PortionTicket";
import { APP_NAME } from "@/lib/config/app";
import { sr } from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";

type AuthShellProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
};

const landing = sr.marketing.landing;
// Claims come from approved copy (see `trustLine` in lib/i18n/sr.ts).
const trustItems = [...landing.trustLine, landing.deviceLine];

/** Auth pages styled as the kitchen pass: the form is an order ticket on a steel rail. */
export function AuthShell({ title, subtitle, children, className }: AuthShellProps) {
  return (
    <main className="relative isolate min-h-dvh overflow-x-clip bg-background lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="relative flex min-h-dvh flex-col items-center justify-center px-4 py-10 sm:px-6 lg:py-12">
        <span aria-hidden="true" className="landing-tiles kitchen-tiles pointer-events-none absolute inset-0 -z-10" />
        <span aria-hidden="true" className="kitchen-heat pointer-events-none absolute -top-40 left-1/2 -z-10 h-80 w-[40rem] max-w-full -translate-x-1/2 rounded-full blur-3xl" />

        <div className="w-full min-w-0 max-w-[440px]">
          {/* Steel rail + clip the ticket hangs from. */}
          <div aria-hidden="true" className="relative mb-[-6px] px-2">
            <div className="kitchen-rail h-3 rounded-full" />
            <span className="kitchen-clip absolute -bottom-2 left-1/2 z-10 h-4 w-12 -translate-x-1/2 rounded-sm" />
          </div>

          <div className="kitchen-ticket">
            <div
              className={cn(
                "landing-ticket rounded-t-xl border border-b-0 border-border-strong bg-surface px-5 pb-8 pt-6 sm:px-8 sm:pt-7",
                className
              )}
            >
              <p aria-hidden="true" className="flex items-center justify-between gap-3 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-text-3">
                <span className="inline-flex items-center gap-1.5 text-accent">
                  <ChefHat className="size-3.5" />
                  Bon · ulaz u kuhinju
                </span>
                <span className="tabular-nums">#0001</span>
              </p>

              <header className="landing-rule mt-3 mb-6 grid gap-2 pt-4">
                <Link href="/" className="focus-ring mb-2 inline-flex min-h-11 w-fit items-center gap-2 rounded-md font-semibold text-text">
                  <LogoMark className="size-9" />
                  <span>{APP_NAME}</span>
                </Link>
                <h1 className="text-ui-2xl font-semibold tracking-tight text-text sm:text-ui-3xl">{title}</h1>
                {subtitle ? <p className="text-sm leading-relaxed text-text-2 sm:text-base">{subtitle}</p> : null}
              </header>

              <div className="[&>div]:gap-4 [&_form]:gap-4">{children}</div>

              <footer className="landing-rule mt-6 flex flex-col items-center gap-1 pt-3 text-center">
                <Link href="/premium" className="focus-ring inline-flex min-h-11 items-center rounded-md px-2 text-sm font-semibold text-text-2 hover:text-text hover:underline">
                  {sr.auth.pricingLink}
                </Link>
                <SiteFooterLinks compact />
              </footer>
            </div>
          </div>
        </div>
      </div>

      <aside
        aria-label={landing.heroTitle}
        className="relative isolate hidden overflow-hidden border-l border-border bg-surface lg:flex lg:flex-col lg:justify-center lg:px-12 lg:py-16 xl:px-20"
      >
        <span aria-hidden="true" className="landing-tiles pointer-events-none absolute inset-0 -z-10" />
        <span aria-hidden="true" className="kitchen-heat pointer-events-none absolute -right-24 -top-24 -z-10 size-[36rem] rounded-full blur-3xl" />

        <div className="mx-auto flex w-full max-w-md flex-col gap-8">
          <div className="flex flex-col gap-4">
            <p className="inline-flex w-fit items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 font-mono text-xs font-semibold uppercase tracking-[0.12em] text-text">
              <span aria-hidden="true" className="landing-ping size-1.5 rounded-full bg-accent" />
              Servis u toku
            </p>
            <p className="text-balance text-[clamp(2rem,3.4vw,3.25rem)] font-semibold leading-[1.05] tracking-tight text-text">
              {landing.heroTitle}
            </p>
          </div>

          {/* The pass: rail with the example ticket hanging from it. */}
          <div>
            <div aria-hidden="true" className="relative mb-[-6px]">
              <div className="kitchen-rail h-3 rounded-full" />
              <span className="kitchen-clip absolute -bottom-2 left-[10.5rem] z-10 h-4 w-10 -translate-x-1/2 rounded-sm" />
            </div>
            <div className="kitchen-ticket kitchen-tilt-r w-full max-w-xs">
              <PortionTicket />
            </div>
          </div>

          <div className="kitchen-board rounded-xl border border-border-strong p-5">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
              Ček-lista smene
            </p>
            <ul className="landing-rule mt-3 flex flex-col gap-2.5 pt-4 text-sm text-text-2">
              {trustItems.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span aria-hidden="true" className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-[4px] border border-accent/50 bg-accent/15 text-accent">
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </aside>
    </main>
  );
}
