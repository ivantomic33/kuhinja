"use client";

import {
  Children,
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils/cn";
import { mergeRefs, setPopover, useFloating, type FloatingAlign, type FloatingSide } from "./floating";
import "./ui-kit.css";

type TriggerProps = {
  ref?: Ref<HTMLElement>;
  "aria-label"?: string;
  "aria-describedby"?: string;
  onPointerEnter?: (event: PointerEvent<HTMLElement>) => void;
  onPointerLeave?: (event: PointerEvent<HTMLElement>) => void;
  onFocus?: (event: FocusEvent<HTMLElement>) => void;
  onBlur?: (event: FocusEvent<HTMLElement>) => void;
};

export type TooltipProps = {
  /** Tooltip text. Falsy content renders the trigger alone. */
  content: ReactNode;
  /** One element that accepts a ref and pointer/focus handlers (button, link, span). */
  children: ReactElement;
  side?: FloatingSide;
  align?: FloatingAlign;
  /** Hover delay in ms before showing. */
  delay?: number;
  className?: string;
};

/**
 * Tooltip, shaped after shadcn/ui `tooltip`, for icon buttons and truncated text.
 * Shows on mouse hover and keyboard focus (not on touch, like shadcn); Escape hides it.
 * Rendered in the popover top layer, so tables and overflow containers do not clip it.
 * Keep `aria-label` on icon-only triggers: when it equals the tooltip text the tooltip
 * is not announced twice.
 */
export function Tooltip({ content, children, side = "top", align = "center", delay = 350, className }: TooltipProps) {
  const id = useId();
  const triggerRef = useRef<HTMLElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);
  useFloating(open, triggerRef, popRef, { side, align, offset: 8 });
  useEffect(() => setPopover(popRef.current, open), [open]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const show = useCallback((wait: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(true), wait);
  }, []);
  const hide = useCallback(() => {
    window.clearTimeout(timer.current);
    setOpen(false);
  }, []);

  const child = Children.only(children);
  if (!content || !isValidElement<TriggerProps>(child)) return child;
  const props = child.props;
  const sameAsLabel = typeof content === "string" && props["aria-label"] === content;

  const trigger = cloneElement(child, {
    ref: mergeRefs(triggerRef, props.ref as Ref<HTMLElement> | undefined),
    "aria-describedby": sameAsLabel ? props["aria-describedby"] : cn(props["aria-describedby"], id) || undefined,
    onPointerEnter: (event: PointerEvent<HTMLElement>) => {
      props.onPointerEnter?.(event);
      if (event.pointerType === "mouse") show(delay);
    },
    onPointerLeave: (event: PointerEvent<HTMLElement>) => {
      props.onPointerLeave?.(event);
      hide();
    },
    onFocus: (event: FocusEvent<HTMLElement>) => {
      props.onFocus?.(event);
      if (event.currentTarget.matches(":focus-visible")) show(0);
    },
    onBlur: (event: FocusEvent<HTMLElement>) => {
      props.onBlur?.(event);
      hide();
    },
  });

  return (
    <>
      {trigger}
      {mounted
        ? createPortal(
            <div ref={popRef} id={id} role="tooltip" popover="manual" data-slot="tooltip" className={cn("ui-pop ui-tooltip", className)}>
              {content}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
