"use client";

import { usePathname, useRouter } from "next/navigation";
import { SegmentedControl } from "@/components/ui/SegmentedControl";

export const STOLOVI_TABS = [
  { value: "raspored", label: "Raspored" },
  { value: "meni", label: "Meni" },
  { value: "lokacija", label: "Lokacija" },
  { value: "rezervacije", label: "Rezervacije" },
] as const;
export type StoloviTab = (typeof STOLOVI_TABS)[number]["value"];

export function StoloviTabs({ value }: { value: StoloviTab }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <SegmentedControl
      ariaLabel="Odeljak"
      options={STOLOVI_TABS}
      value={value}
      onChange={(tab) => router.push(tab === "raspored" ? pathname : `${pathname}?tab=${tab}`)}
      className="w-fit"
    />
  );
}
