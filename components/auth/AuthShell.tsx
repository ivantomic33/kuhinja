import type { ReactNode } from "react";
import Link from "next/link";
import { LogoMark } from "@/components/brand/LogoMark";
import { SiteFooterLinks } from "@/components/legal/SiteFooterLinks";
import { APP_NAME } from "@/lib/config/app";
import * as sr from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";

type AuthShellProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
};

/**
 * Centered glass card, adapted from 21st.dev "Modern & Stunning sign in" (@preetsuthar17, MIT).
 * Field/button restyle is scoped here because AuthField is shared with app sheets.
 */
export function AuthShell({ title, subtitle, children, className }: AuthShellProps) {
  return (
    <main className="relative isolate flex min-h-dvh flex-col items-center justify-center overflow-x-clip bg-background px-4 py-12">
      <span aria-hidden="true" className="kitchen-heat pointer-events-none absolute -top-56 left-1/2 -z-10 h-96 w-[44rem] max-w-full -translate-x-1/2 rounded-full opacity-50 blur-3xl" />

      <div
        className={cn(
          "w-full min-w-0 max-w-sm rounded-3xl bg-gradient-to-r from-white/[0.06] to-background p-8 shadow-2xl shadow-black/50 backdrop-blur-sm",
          "[&>div]:gap-4 [&_form]:gap-4",
          "[&_input]:rounded-xl [&_input]:bg-white/10 [&_input:not([aria-invalid=true])]:border-transparent",
          "[&_button]:rounded-full",
          className
        )}
      >
        <header className="mb-6 flex flex-col items-center text-center">
          <Link href="/" aria-label={APP_NAME} className="focus-ring mb-6 grid size-12 place-items-center rounded-full bg-white/10 shadow-lg">
            <LogoMark className="size-7" />
          </Link>
          <h1 className="text-ui-2xl font-semibold tracking-tight text-text">{title}</h1>
          {subtitle ? <p className="mt-1.5 text-sm text-text-2">{subtitle}</p> : null}
        </header>

        {children}
      </div>

      <footer className="mt-10 flex flex-col items-center gap-1 text-center">
        <Link href="/premium" className="focus-ring inline-flex min-h-11 items-center rounded-md px-2 text-sm font-semibold text-text-2 hover:text-text">
          {sr.auth.pricingLink}
        </Link>
        <SiteFooterLinks compact />
      </footer>
    </main>
  );
}
