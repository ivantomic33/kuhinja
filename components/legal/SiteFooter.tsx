import Link from "next/link";
import { LogoMark } from "@/components/brand/LogoMark";
import { textLinkClass } from "@/components/marketing/landing-links";
import { serviceProvider } from "@/content/service-provider";
import { sr } from "@/lib/i18n/sr";
import { SiteFooterLinks } from "./SiteFooterLinks";

export function SiteFooter() {
  const { name, pib, registrationNumber, address, email, phone } = serviceProvider;
  const copy = sr.marketing.landing;
  const details = [
    ["Naziv firme", name],
    ["PIB", pib],
    ["Matični broj", registrationNumber],
    ["Adresa", address],
    ["Kontakt email", email ? <a href={`mailto:${email}`} className={`${textLinkClass} break-all underline`}>{email}</a> : undefined],
    ["Telefon", phone],
  ] as const;
  const visibleDetails = details.filter(([, value]) => value);

  return (
    <footer className="border-t border-border bg-background text-text">
      <div className="page-gutter mx-auto max-w-app space-y-5 py-7 sm:py-9">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <p className="inline-flex items-center gap-2 text-sm font-semibold">
            <LogoMark className="size-8" />
            {sr.app.name}
          </p>
          <nav aria-label="Podnožje" className="flex flex-wrap gap-x-4 text-sm">
            <Link href="/kako-poceti" className={textLinkClass}>{copy.footerHow}</Link>
            <Link href="/premium" className={textLinkClass}>{copy.footerPremium}</Link>
            <Link href="/login" prefetch={false} className={textLinkClass}>{sr.marketing.footerLogin}</Link>
          </nav>
        </div>
        {visibleDetails.length ? <div>
          <p className="mb-3 text-sm font-semibold">Pružalac usluge</p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
            {visibleDetails.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="font-medium">{label}</dt>
                <dd className="mt-1 break-words text-text-2">{value}</dd>
              </div>
            ))}
          </dl>
        </div> : null}
        <SiteFooterLinks className="border-t border-border pt-2" />
        <p className="text-sm text-text-2">© {new Date().getFullYear()} {sr.app.name}</p>
      </div>
    </footer>
  );
}
