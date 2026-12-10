import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * One settings block: description column (35 %) + controls (65 %), stacked on
 * narrow containers. `wide` puts the controls under the heading (tables, editor).
 * No hooks, so server and client components can both render it.
 */
export function SettingsSection({
  id,
  title,
  description,
  wide = false,
  tone,
  children,
}: {
  id: string;
  title: string;
  description?: ReactNode;
  wide?: boolean;
  tone?: "danger";
  children: ReactNode;
}) {
  const headingId = `${id}-title`;
  return (
    <section id={id} aria-labelledby={headingId} className={cn("stx-sec", wide && "is-wide", tone === "danger" && "is-danger")}>
      <div className="stx-sec-aside">
        <h2 id={headingId} className="stx-sec-title">{title}</h2>
        {description ? <p className="stx-sec-desc">{description}</p> : null}
      </div>
      <div className="stx-sec-body">{children}</div>
    </section>
  );
}
