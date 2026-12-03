import { cloneElement, isValidElement, type HTMLAttributes, type ReactElement, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import "./bubble.css";

/**
 * Chat bubble, API-compatible with shadcn/ui `bubble` (base):
 * `Bubble`, `BubbleContent`, `BubbleReactions`, `BubbleGroup`.
 * Styled with the app's design tokens (see bubble.css) instead of Tailwind,
 * because `cn` here does not merge conflicting utility classes.
 */

export type BubbleVariant =
  | "default"
  | "secondary"
  | "muted"
  | "tinted"
  | "outline"
  | "ghost"
  | "destructive";

export type BubbleAlign = "start" | "end";

export type BubbleProps = HTMLAttributes<HTMLDivElement> & {
  variant?: BubbleVariant;
  align?: BubbleAlign;
};

export function Bubble({ variant = "default", align = "start", className, ...rest }: BubbleProps) {
  return (
    <div
      data-slot="bubble"
      data-variant={variant}
      data-align={align}
      className={cn("ui-bubble", className)}
      {...rest}
    />
  );
}

export type BubbleContentProps = HTMLAttributes<HTMLDivElement> & {
  /** Render as another element (e.g. `<a href>` or `<button>`); props and children are merged in. */
  render?: ReactElement<{ className?: string; children?: ReactNode }>;
};

export function BubbleContent({ render, className, children, ...rest }: BubbleContentProps) {
  const classes = cn("ui-bubble-content", className);
  if (render && isValidElement(render)) {
    return cloneElement(render, {
      ...rest,
      "data-slot": "bubble-content",
      className: cn(classes, render.props.className),
      children: children ?? render.props.children,
    } as Record<string, unknown>);
  }
  return (
    <div data-slot="bubble-content" className={classes} {...rest}>
      {children}
    </div>
  );
}

export type BubbleReactionsProps = HTMLAttributes<HTMLDivElement> & {
  side?: "top" | "bottom";
  align?: BubbleAlign;
};

export function BubbleReactions({ side = "bottom", align = "end", className, ...rest }: BubbleReactionsProps) {
  return (
    <div
      data-slot="bubble-reactions"
      data-side={side}
      data-align={align}
      className={cn("ui-bubble-reactions", className)}
      {...rest}
    />
  );
}

export function BubbleGroup({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="bubble-group" className={cn("ui-bubble-group", className)} {...rest} />;
}
