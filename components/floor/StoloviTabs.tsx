"use client";

import { usePathname, useRouter } from "next/navigation";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { STOLOVI_TABS, type StoloviTab } from "@/lib/floor/tabs";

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
