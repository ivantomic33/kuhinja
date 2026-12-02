import type { ReactNode } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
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

export function AuthShell({ title, subtitle, children, className }: AuthShellProps) {
  return (
    <main className="relative isolate min-h-dvh overflow-x-clip bg-background lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="relative flex min-h-dvh flex-col items-center justify-center px-4 py-8 sm:px-6 lg:py-12">
        <span aria-hidden="true" className="landing-tiles pointer-events-none absolute inset-0 -z-10 lg:hidden" />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-80 blur-3xl lg:hidden"
          style={{ background: "radial-gradient(ellipse at 50% 0%, color-mix(in srgb, var(--accent) 14%, transparent), transparent 70%)" }}
        />
        <div className={cn(
          "w-full min-w-0 max-w-[420px] rounded-[var(--radius-xl)] border border-border bg-surface p-5 shadow-mockup sm:p-8 lg:border-transparent lg:bg-transparent lg:p-0 lg:shadow-none",
          className
        )}>
          <header className="mb-6 grid gap-2">
            <Link href="/" className="focus-ring mb-3 inline-flex min-h-11 w-fit items-center gap-2 rounded-md font-semibold text-text">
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

      <aside
        aria-label={landing.heroTitle}
        className="relative isolate hidden overflow-hidden border-l border-border bg-surface lg:flex lg:flex-col lg:justify-center lg:px-12 lg:py-16 xl:px-20"
      >
        <span aria-hidden="true" className="landing-tiles pointer-events-none absolute inset-0 -z-10" />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 -z-10 size-[36rem] rounded-full blur-3xl"
          style={{ background: "radial-gradient(circle, color-mix(in srgb, var(--accent) 18%, transparent), transparent 68%)" }}
        />
        <div className="mx-auto flex w-full max-w-md flex-col gap-8">
          <div className="flex flex-col gap-4">
            <p className="inline-flex w-fit items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-sm font-semibold text-text">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
              Kalkulator troška porcije za restorane
            </p>
            <p className="text-balance text-[clamp(2rem,3.4vw,3.25rem)] font-semibold leading-[1.05] tracking-tight text-text">
              {landing.heroTitle}
            </p>
          </div>
          <div className="w-full max-w-xs [filter:drop-shadow(0_16px_28px_rgb(0_0_0/0.5))]">
            <PortionTicket />
          </div>
          <ul className="landing-rule flex flex-col gap-2 pt-5 text-sm text-text-2">
            {trustItems.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </main>
  );
}
