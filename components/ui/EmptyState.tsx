import type { ReactNode } from "react";
import * as sr from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";
import { PrimaryButton } from "./PrimaryButton";

export type EmptyStateProps = {
  icon?: ReactNode;
  title?: string;
  titleAs?: "p" | "h1";
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  action?: ReactNode;
  className?: string;
};

export function EmptyState({
  icon,
  title = sr.ui.emptyState.defaultTitle,
  titleAs: Title = "p",
  description,
  actionLabel = sr.ui.emptyState.defaultAction,
  onAction,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div role="status" className={cn("tp-empty", className)}>
      {icon ? (
        <div className="tp-empty-icon [&_svg]:size-[26px]" aria-hidden="true">
          {icon}
        </div>
      ) : null}

      <Title className="m-0 text-ui-lg font-semibold text-text">{title}</Title>
      {description ? <p>{description}</p> : null}

      {action ? (
        <div className="tp-empty-actions">{action}</div>
      ) : onAction ? (
        <div className="tp-empty-actions">
          <PrimaryButton onClick={onAction}>{actionLabel}</PrimaryButton>
        </div>
      ) : null}
    </div>
  );
}
