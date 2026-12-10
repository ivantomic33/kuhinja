import Link from "next/link";
import { LogoMark } from "@/components/brand/LogoMark";
import { textLinkClass } from "@/components/marketing/landing-links";
import { RuixenFooterLayout } from "@/components/ui/ruixen-footer03";
import { serviceProvider } from "@/content/service-provider";
import * as sr from "@/lib/i18n/sr";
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
    <RuixenFooterLayout
      brand={
        <Link href="/" className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-sm font-semibold">
          <LogoMark className="size-10" />
          {sr.app.name}
        </Link>
      }
      navigation={
        <div className="grid grid-cols-2 gap-x-4 sm:gap-x-8">
          <div>
            <h2 className="mb-2 text-sm font-semibold">{sr.app.name}</h2>
            <nav aria-label={sr.app.name} className="flex flex-col items-start text-sm">
              <Link href="/kako-poceti" className={textLinkClass}>{copy.footerHow}</Link>
              <Link href="/blog/kuhinja-trebovanje-namernice-recenzije" className={textLinkClass}>{copy.footerKitchenGuide}</Link>
              <Link href="/premium" className={textLinkClass}>{copy.footerPremium}</Link>
              <Link href="/login" prefetch={false} className={textLinkClass}>{sr.marketing.footerLogin}</Link>
            </nav>
          </div>
          <div>
            <h2 className="mb-2 text-sm font-semibold">{sr.legal.footerNavLabel}</h2>
            <SiteFooterLinks className="flex-col items-start" />
          </div>
        </div>
      }
      details={visibleDetails.length ? (
        <div>
          <p className="mb-3 text-sm font-semibold">Pružalac usluge</p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
            {visibleDetails.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="font-medium">{label}</dt>
                <dd className="mt-1 break-words text-text-2">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
      copyright={<p>© {new Date().getFullYear()} {sr.app.name}</p>}
    />
  );
}
