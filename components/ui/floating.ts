"use client";

import { useLayoutEffect, type RefObject } from "react";

export type FloatingSide = "top" | "bottom" | "left" | "right";
export type FloatingAlign = "start" | "center" | "end";

type Options = { side?: FloatingSide; align?: FloatingAlign; offset?: number; matchWidth?: boolean };

const VIEWPORT_PAD = 8;
const OPPOSITE: Record<FloatingSide, FloatingSide> = { top: "bottom", bottom: "top", left: "right", right: "left" };

function fits(side: FloatingSide, a: DOMRect, w: number, h: number, offset: number): boolean {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (side === "top") return a.top - offset - h >= VIEWPORT_PAD;
  if (side === "bottom") return a.bottom + offset + h <= vh - VIEWPORT_PAD;
  if (side === "left") return a.left - offset - w >= VIEWPORT_PAD;
  return a.right + offset + w <= vw - VIEWPORT_PAD;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

/**
 * Places a fixed-position floating element (popover top layer) next to its anchor.
 * Flips to the opposite side when it does not fit and clamps to the viewport.
 * Uses CSSOM writes, which the app's style-src CSP allows (unlike style attributes).
 */
export function placeFloating(anchor: Element, el: HTMLElement, { side = "bottom", align = "start", offset = 6, matchWidth = false }: Options = {}) {
  const a = anchor.getBoundingClientRect();
  if (matchWidth) el.style.minWidth = `${a.width}px`;
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const actual = fits(side, a, w, h, offset) || !fits(OPPOSITE[side], a, w, h, offset) ? side : OPPOSITE[side];
  const vertical = actual === "top" || actual === "bottom";
  let top: number;
  let left: number;
  if (vertical) {
    top = actual === "top" ? a.top - offset - h : a.bottom + offset;
    left = align === "start" ? a.left : align === "end" ? a.right - w : a.left + a.width / 2 - w / 2;
  } else {
    left = actual === "left" ? a.left - offset - w : a.right + offset;
    top = align === "start" ? a.top : align === "end" ? a.bottom - h : a.top + a.height / 2 - h / 2;
  }
  el.style.top = `${clamp(top, VIEWPORT_PAD, window.innerHeight - h - VIEWPORT_PAD)}px`;
  el.style.left = `${clamp(left, VIEWPORT_PAD, window.innerWidth - w - VIEWPORT_PAD)}px`;
  el.dataset.side = actual;
}

/** Keeps a floating element positioned while `open`, following scroll, resize and size changes. */
export function useFloating(
  open: boolean,
  anchorRef: RefObject<Element | null>,
  floatingRef: RefObject<HTMLElement | null>,
  options: Options = {},
) {
  const { side, align, offset, matchWidth } = options;
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const el = floatingRef.current;
    if (!open || !anchor || !el) return;
    const update = () => placeFloating(anchor, el, { side, align, offset, matchWidth });
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    const observer = new ResizeObserver(update);
    observer.observe(el);
    observer.observe(anchor);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
      observer.disconnect();
    };
  }, [open, anchorRef, floatingRef, side, align, offset, matchWidth]);
}

/** Shows/hides a `popover` element without throwing when it is already in that state. */
export function setPopover(el: HTMLElement | null, open: boolean) {
  if (!el || typeof el.showPopover !== "function") return;
  const shown = el.matches(":popover-open");
  if (open && !shown) el.showPopover();
  else if (!open && shown) el.hidePopover();
}

type AnyRef<T> = ((value: T | null) => void) | RefObject<T | null> | null | undefined;

/** Merges several refs into one callback ref. */
export function mergeRefs<T>(...refs: AnyRef<T>[]) {
  return (value: T | null) => {
    for (const ref of refs) {
      if (typeof ref === "function") ref(value);
      else if (ref) (ref as { current: T | null }).current = value;
    }
  };
}
