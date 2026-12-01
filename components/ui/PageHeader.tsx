import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export type PageHeaderProps = {
  title: string;
  /** Legacy single-line description (kept for pages not yet migrated). */
  description?: string;
  /** Mockup lead line: parts joined with dot separators (`·`). Falsy parts are skipped. */
  lead?: ReactNode[];
  /** Badge / chip rendered next to the title (e.g. plan or status chip). */
  titleAddon?: ReactNode;
  /** The single primary action (full width on ≤719 px). */
  primary?: ReactNode;
  /** Secondary actions (outline buttons) rendered before the primary. */
  actions?: ReactNode;
  /** Legacy action slot (kept for compatibility). */
  action?: ReactNode;
  eyebrow?: ReactNode;
  className?: string;
};

/** Page header used on every app page: title, lead line, one primary button. */
export function PageHeader({
  title,
  description,
  lead,
  titleAddon,
  primary,
  actions,
  action,
  eyebrow,
  className,
}: PageHeaderProps) {
  const leadParts = (lead ?? []).filter((part) => part !== null && part !== undefined && part !== false && part !== "");
  const hasActions = Boolean(primary || actions || action);
  return (
    <header className={cn("tp-ph", className)}>
      <div className="min-w-0 flex flex-col">
        {eyebrow ? <div className="app-eyebrow">{eyebrow}</div> : null}
        <h1>
          {title}
          {titleAddon}
        </h1>
        {leadParts.length ? (
          <p className="tp-ph-lead">
            {leadParts.map((part, index) => (
              <Fragment key={index}>
                {index > 0 ? <span className="tp-ph-sep" aria-hidden="true" /> : null}
                <span>{part}</span>
              </Fragment>
            ))}
          </p>
        ) : description ? (
          <p className="tp-ph-lead max-w-2xl">{description}</p>
        ) : null}
      </div>
      {hasActions ? (
        <div className="tp-ph-acts">
          {actions}
          {action}
          {primary ? <span className="tp-primary flex [&>*]:flex-1">{primary}</span> : null}
        </div>
      ) : null}
    </header>
  );
}
