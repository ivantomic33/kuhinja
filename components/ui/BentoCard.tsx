import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export type BentoCardProps = HTMLAttributes<HTMLElement> & {
  header?: ReactNode;
  footer?: ReactNode;
  children?: ReactNode;
  as?: "article" | "section" | "div";
  dense?: boolean;
  /** Remove default body padding (e.g. full-bleed tables). */
  flush?: boolean;
  bodyClassName?: string;
  headerClassName?: string;
  footerClassName?: string;
};

export function BentoCard({
  header,
  footer,
  children,
  className,
  dense = false,
  flush = false,
  bodyClassName,
  headerClassName,
  footerClassName,
  as: Comp = "article",
  ...rest
}: BentoCardProps) {
  return (
    <Comp
      className={cn(
        // App mockup `.cd`: #16161a, 1px #26262c, radius 12, no shadow.
        "flex flex-col overflow-hidden rounded-[12px]",
        "border border-[var(--line)] bg-[var(--card)] text-text",
        "min-w-0",
        className
      )}
      {...rest}
    >
      {header ? (
        <div
          className={cn(
            "flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-[18px] py-3",
            "max-[719px]:px-3.5",
            headerClassName
          )}
        >
          {header}
        </div>
      ) : null}

      {children != null ? (
        <div
          className={cn(
            "flex flex-1 flex-col",
            flush
              ? "gap-0 p-0"
              : dense
                ? "gap-3 px-[18px] py-4 max-[719px]:px-3.5"
                : "gap-4 px-[18px] py-4 max-[719px]:px-3.5",
            bodyClassName
          )}
        >
          {children}
        </div>
      ) : null}

      {footer ? (
        <div
          className={cn(
            "flex min-h-14 flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] px-[18px] py-2.5 text-ui-sm text-text-2",
            "max-[719px]:px-3.5",
            footerClassName
          )}
        >
          {footer}
        </div>
      ) : null}
    </Comp>
  );
}
