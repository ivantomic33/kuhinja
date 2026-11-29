import Link from "next/link";
import { primaryCtaClass } from "./landing-links";

export function LandingPilot() {
  return (
    <section
      aria-labelledby="pilot-title"
      className="rounded-2xl border border-border-strong bg-surface p-6 text-center shadow-[var(--shadow)] sm:p-8"
    >
      <p className="app-eyebrow">Pilot program</p>
      <h2
        id="pilot-title"
        className="mt-2 text-balance text-ui-kpi font-semibold tracking-tight text-text"
      >
        Probaj TreuPlate u svom lokalu
      </h2>
      <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-text-2 sm:text-base">
        Prijavi lokal za pilot. Dobijaš Pro pristup dok traje program, bez obaveze da ostaneš na
        plaćenom paketu posle.
      </p>
      <Link
        href="/register?pilot=1"
        prefetch={false}
        className={`${primaryCtaClass} mt-5 inline-flex`}
      >
        Prijavi lokal za pilot
      </Link>
    </section>
  );
}
