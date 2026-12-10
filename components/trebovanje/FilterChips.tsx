"use client";

import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { trebovanjeSr as t } from "@/lib/i18n/trebovanje";

export type TrebovanjeFilter = "all" | "urgent" | "cooks";

const LABEL: Record<TrebovanjeFilter, string> = { all: t.chipAll, urgent: t.chipUrgent, cooks: t.chipFromCooks };

/** Segmented filter with live counts (house SegmentedControl: radiogroup + arrow keys). */
export function FilterChips({ value, counts, onChange }: {
  value: TrebovanjeFilter;
  counts: Record<TrebovanjeFilter, number>;
  onChange: (next: TrebovanjeFilter) => void;
}) {
  return (
    <SegmentedControl
      ariaLabel={t.filtersLabel}
      className="treb-seg"
      value={value}
      onChange={onChange}
      options={(Object.keys(LABEL) as TrebovanjeFilter[]).map((key) => ({
        value: key,
        label: LABEL[key],
        badge: String(counts[key]),
      }))}
    />
  );
}
