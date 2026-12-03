"use client";

import {
  Children,
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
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
  onPointerEnter?: (event: PointerEvent<HTMLElement>) => void;
  onPointerLeave?: (event: PointerEvent<HTMLElement>) => void;
  onFocus?: (event: FocusEvent<HTMLElement>) => void;
  onBlur?: (event: FocusEvent<HTMLElement>) => void;
};

export type HoverCardProps = {
  /** Preview shown next to the trigger. */
  content: ReactNode;
  /** One focusable element, usually a link to the full page the card previews. */
  children: ReactElement;
  side?: FloatingSide;
  align?: FloatingAlign;
  openDelay?: number;
  closeDelay?: number;
  className?: string;
};

/**
 * Hover card, shaped after shadcn/ui `hover-card`: a rich preview for sighted mouse and
 * keyboard users. It is supplemental, so the trigger must work on its own (e.g. a link);
 * the pointer can move into the card without closing it.
 */
export function HoverCard({ content, children, side = "bottom", align = "start", openDelay = 500, closeDelay = 200, className }: HoverCardProps) {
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

  const schedule = useCallback((next: boolean, wait: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(next), wait);
  }, []);

  const child = Children.only(children);
  if (!content || !isValidElement<TriggerProps>(child)) return child;
  const props = child.props;

  const trigger = cloneElement(child, {
    ref: mergeRefs(triggerRef, props.ref as Ref<HTMLElement> | undefined),
    onPointerEnter: (event: PointerEvent<HTMLElement>) => {
      props.onPointerEnter?.(event);
      if (event.pointerType === "mouse") schedule(true, openDelay);
    },
    onPointerLeave: (event: PointerEvent<HTMLElement>) => {
      props.onPointerLeave?.(event);
      if (event.pointerType === "mouse") schedule(false, closeDelay);
    },
    onFocus: (event: FocusEvent<HTMLElement>) => {
      props.onFocus?.(event);
      if (event.currentTarget.matches(":focus-visible")) schedule(true, openDelay);
    },
    onBlur: (event: FocusEvent<HTMLElement>) => {
      props.onBlur?.(event);
      schedule(false, 0);
    },
  });

  return (
    <>
      {trigger}
      {mounted
        ? createPortal(
            <div
              ref={popRef}
              popover="manual"
              data-slot="hover-card"
              className={cn("ui-pop ui-surface ui-hover-card", className)}
              onPointerEnter={() => window.clearTimeout(timer.current)}
              onPointerLeave={() => schedule(false, closeDelay)}
            >
              {content}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
