"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export type ChipProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "onSelect"
> & {
  /** Selected / active state */
  selected?: boolean;
  /** Makes the chip toggleable via click */
  selectable?: boolean;
  /** Called when selection should change (selectable only) */
  onSelectedChange?: (selected: boolean) => void;
  /** Optional leading icon */
  icon?: ReactNode;
};

export function Chip({
  selected = false,
  selectable = false,
  onSelectedChange,
  icon,
  className,
  children,
  type = "button",
  disabled,
  onClick,
  ...rest
}: ChipProps) {
  const handleClick: ButtonHTMLAttributes<HTMLButtonElement>["onClick"] = (
    event
  ) => {
    if (selectable && !disabled) {
      onSelectedChange?.(!selected);
    }
    onClick?.(event);
  };

  return (
    <button
      type={type}
      disabled={disabled}
      aria-pressed={selectable ? selected : undefined}
      onClick={handleClick}
      className={cn(
        "tp-fc transition-colors outline-none focus-ring",
        "disabled:cursor-not-allowed disabled:border-dashed",
        // Mockup `.fc`: neutral pill; selected = surface-3 + strong border (not orange).
        selected && "border-border-strong bg-surface-3 text-text",
        className
      )}
      {...rest}
    >
      {icon ? <span className="shrink-0">{icon}</span> : null}
      <span>{children}</span>
    </button>
  );
}

export type StatusTone = "neutral" | "ok" | "warn" | "bad" | "info";

/** Read-only status chip (mockup `.chip` ok / warn / bad / info). */
export function StatusChip({
  tone = "neutral",
  dot = false,
  className,
  children,
}: {
  tone?: StatusTone;
  dot?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className={cn("tp-chip", className)} data-tone={tone === "neutral" ? undefined : tone}>
      {dot ? <span className="tp-chip-dot" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}
