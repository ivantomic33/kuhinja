import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import "./landing-fx.css";

/** Pill label above a landing section title (21st.dev "badge" style). */
export function SectionEyebrow({
  icon: Icon,
  live = false,
  children,
  className = "",
}: {
  icon?: LucideIcon;
  /** Pulsing dot instead of an icon, for "in progress" labels. */
  live?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <p className={`fx-eyebrow inline-flex w-fit items-center gap-2 rounded-full px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-accent ${className}`}>
      {live ? (
        <span aria-hidden="true" className="landing-ping size-1.5 rounded-full bg-accent" />
      ) : Icon ? (
        <Icon aria-hidden="true" className="size-3.5" strokeWidth={2} />
      ) : null}
      {children}
    </p>
  );
}

/** Shared title class: soft top-to-bottom metallic gradient on the text. */
export const sectionTitleClass = "fx-heading text-balance text-ui-2xl sm:text-ui-3xl";
