import type { ReactNode } from "react";
import { SiteFooter } from "@/components/legal/SiteFooter";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";

export default function MarketingLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-background text-text">
      <MarketingHeader />
      {children}
      <SiteFooter />
    </div>
  );
}
