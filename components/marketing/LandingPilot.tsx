import Link from "next/link";
import * as sr from "@/lib/i18n/sr";
import { textLinkClass } from "./landing-links";

export function LandingPilot() {
  return (
    <Link
      href="/register?pilot=1"
      prefetch={false}
      className={textLinkClass}
    >
      {sr.marketing.landing.pilotCta}
    </Link>
  );
}
