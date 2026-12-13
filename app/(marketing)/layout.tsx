import type { ReactNode } from "react";
import { SiteFooter } from "@/components/legal/SiteFooter";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import "@/components/marketing/landing/landing.css";

export default function MarketingLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="fr-site min-h-dvh overflow-x-clip bg-background text-text">
      <MarketingHeader />
      {children}
      <SiteFooter />
    </div>
  );
}
