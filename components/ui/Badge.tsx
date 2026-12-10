import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/** Port of the 21st.dev / ReUI "badge-variants" Badge, mapped onto house tokens. */
export type BadgeVariant =
  | "primary"
  | "secondary"
  | "success"
  | "warning"
  | "info"
  | "destructive"
  | "mono";
export type BadgeAppearance = "solid" | "outline" | "light" | "stroke" | "ghost";
export type BadgeSize = "xs" | "sm" | "md" | "lg";

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  variant?: BadgeVariant;
  appearance?: BadgeAppearance;
  size?: BadgeSize;
  shape?: "default" | "circle";
  disabled?: boolean;
  children: ReactNode;
};

// Solid fills use dark ink text: white on these mid-tone fills fails WCAG contrast.
const TONE: Record<BadgeVariant, { solid: string; soft: string; line: string; text: string }> = {
  primary: { solid: "bg-accent text-text-on-accent", soft: "bg-[var(--accent-soft)]", line: "border-[var(--accent-line)]", text: "text-accent" },
  secondary: { solid: "bg-surface-2 text-text-2", soft: "bg-surface-2", line: "border-border-strong", text: "text-text-2" },
  success: { solid: "bg-success text-accent-ink", soft: "bg-[var(--success-soft)]", line: "border-success-line", text: "text-success" },
  warning: { solid: "bg-warning text-accent-ink", soft: "bg-[var(--warning-soft)]", line: "border-warning-line", text: "text-warning" },
  info: { solid: "bg-violet-400 text-accent-ink", soft: "bg-violet-500/12", line: "border-violet-500/30", text: "text-violet-400" },
  destructive: { solid: "bg-danger text-accent-ink", soft: "bg-[var(--danger-soft)]", line: "border-danger/30", text: "text-danger-text" },
  mono: { solid: "bg-text text-bg", soft: "bg-text/10", line: "border-text/15", text: "text-text" },
};

// Padding kept apart from size so ghost can drop it (cn does not dedupe classes).
const SIZE: Record<BadgeSize, { box: string; pad: string; radius: string }> = {
  lg: { box: "h-7 min-w-7 gap-1.5 text-ui-xs [&_svg]:size-3.5", pad: "px-2", radius: "rounded-[6px]" },
  md: { box: "h-6 min-w-6 gap-1.5 text-ui-xs [&_svg]:size-3.5", pad: "px-[0.45rem]", radius: "rounded-[6px]" },
  sm: { box: "h-5 min-w-5 gap-1 text-[0.6875rem] leading-3 [&_svg]:size-3", pad: "px-[0.325rem]", radius: "rounded-[4px]" },
  xs: { box: "h-4 min-w-4 gap-1 text-[0.625rem] leading-2 [&_svg]:size-3", pad: "px-1", radius: "rounded-[4px]" },
};

function toneClasses(variant: BadgeVariant, appearance: BadgeAppearance) {
  const t = TONE[variant];
  switch (appearance) {
    case "solid":
      return cn(t.solid, "border-transparent");
    case "outline":
      return cn(t.soft, t.line, t.text);
    case "light":
      return cn(t.soft, "border-transparent", t.text);
    case "ghost":
      return cn("border-transparent bg-transparent", t.text);
    case "stroke":
      return "border-border bg-transparent text-text-2";
  }
}

export function Badge({
  variant = "secondary",
  appearance = "solid",
  size = "md",
  shape = "default",
  disabled,
  className,
  children,
  ...rest
}: BadgeProps) {
  const s = SIZE[size];
  return (
    <span
      data-slot="badge"
      aria-disabled={disabled || undefined}
      className={cn(
        "focus-ring inline-flex items-center justify-center border font-medium whitespace-nowrap",
        "[&_svg]:-ms-px [&_svg]:shrink-0",
        s.box,
        appearance !== "ghost" && s.pad,
        shape === "circle" ? "rounded-full" : s.radius,
        toneClasses(variant, appearance),
        disabled && "pointer-events-none opacity-50",
        className
      )}
      {...rest}
    >
      {children}
    </span>
  );
}
