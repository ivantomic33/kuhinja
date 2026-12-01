"use client";

import { SlidersHorizontal } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { appShellSr } from "@/lib/i18n/app-shell";
import { cn } from "@/lib/utils/cn";
import { BottomSheet } from "./BottomSheet";
import { PrimaryButton } from "./PrimaryButton";

export type FilterBarProps = {
  /** Search input (always visible). */
  search?: ReactNode;
  /** Filter chips / segmented controls: inline on ≥720 px, in a sheet below. */
  filters: ReactNode;
  /** Number of active filters shown on the mobile "Filteri" button. */
  activeCount?: number;
  /** Trailing controls that stay visible (e.g. view toggle). */
  trailing?: ReactNode;
  className?: string;
};

/** Mockup `.fbar`: search + filter chips; ≤719 px chips move into a BottomSheet. */
export function FilterBar({ search, filters, activeCount = 0, trailing, className }: FilterBarProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <div className={cn("tp-fbar mb-3 flex flex-wrap items-center gap-2", className)}>
      {search ? <div className="min-w-0 flex-1 sm:max-w-[340px]">{search}</div> : null}
      <div className="tp-fchips flex flex-wrap gap-1.5">{filters}</div>
      <button
        ref={trigger}
        type="button"
        className="tp-fc tp-fbtn focus-ring"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <SlidersHorizontal className="size-4" aria-hidden="true" />
        {appShellSr.filters}
        {activeCount > 0 ? <span className="tp-fc-n">{activeCount}</span> : null}
      </button>
      {trailing}
      <BottomSheet
        open={open}
        onClose={() => setOpen(false)}
        title={appShellSr.filters}
        returnFocusRef={trigger}
        footer={<PrimaryButton fullWidth onClick={() => setOpen(false)}>{appShellSr.filtersApply}</PrimaryButton>}
      >
        <div className="flex flex-wrap gap-2">{filters}</div>
      </BottomSheet>
    </div>
  );
}
