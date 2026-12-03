"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
} from "react";
import { ArrowDown } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import "./ui-kit.css";

type ScrollerContext = {
  viewportRef: RefObject<HTMLDivElement | null>;
  atEnd: boolean;
  setAtEnd: (value: boolean) => void;
  scrollToEnd: (smooth?: boolean) => void;
  defaultScrollPosition: "start" | "end";
};

const Ctx = createContext<ScrollerContext | null>(null);
const END_SLACK = 24;

function useScroller() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("MessageScroller parts must be inside <MessageScroller>");
  return ctx;
}

/**
 * Chat transcript scroller, shaped after shadcn/ui `message-scroller`:
 * `MessageScroller` > `MessageScrollerViewport` > `MessageScrollerContent` > `MessageScrollerItem`,
 * plus `MessageScrollerButton`. Opens at the newest message, keeps following new rows
 * while the reader is at the end, and keeps the reader's place when they scrolled up.
 * Give it a height (it fills its parent; cap it with max-height).
 */
export function MessageScroller({
  defaultScrollPosition = "end",
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { defaultScrollPosition?: "start" | "end"; children: ReactNode }) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [atEnd, setAtEnd] = useState(true);
  const scrollToEnd = useCallback((smooth = true) => {
    const el = viewportRef.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth && !reduce ? "smooth" : "auto" });
  }, []);
  return (
    <Ctx.Provider value={{ viewportRef, atEnd, setAtEnd, scrollToEnd, defaultScrollPosition }}>
      <div data-slot="message-scroller" className={cn("ui-scroller", className)} {...rest}>
        {children}
      </div>
    </Ctx.Provider>
  );
}

export function MessageScrollerViewport({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const { viewportRef, setAtEnd, scrollToEnd, defaultScrollPosition } = useScroller();
  const followRef = useRef(defaultScrollPosition === "end");

  useLayoutEffect(() => {
    if (defaultScrollPosition === "end") scrollToEnd(false);
  }, [defaultScrollPosition, scrollToEnd]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => {
      const end = el.scrollHeight - el.scrollTop - el.clientHeight <= END_SLACK;
      followRef.current = end;
      setAtEnd(end);
    };
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    // New rows (or images/fonts settling) grow the content: stay pinned only if the reader was at the end.
    const observer = new ResizeObserver(() => {
      if (followRef.current) scrollToEnd(false);
      else measure();
    });
    for (const child of Array.from(el.children)) observer.observe(child);
    return () => {
      el.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, [viewportRef, setAtEnd, scrollToEnd]);

  return (
    <div
      ref={viewportRef}
      data-slot="message-scroller-viewport"
      role="region"
      tabIndex={0}
      className={cn("ui-scroller-viewport", className)}
      {...rest}
    >
      {children}
    </div>
  );
}

export function MessageScrollerContent({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="message-scroller-content" role="log" aria-live="polite" className={cn("ui-scroller-content", className)} {...rest} />;
}

export function MessageScrollerItem({ messageId, className, ...rest }: HTMLAttributes<HTMLDivElement> & { messageId?: string }) {
  return <div data-slot="message-scroller-item" data-message-id={messageId} className={className} {...rest} />;
}

export function MessageScrollerButton({ className, children, ...rest }: HTMLAttributes<HTMLButtonElement>) {
  const { atEnd, scrollToEnd } = useScroller();
  return (
    <button
      type="button"
      data-slot="message-scroller-button"
      data-hidden={atEnd}
      tabIndex={atEnd ? -1 : undefined}
      aria-hidden={atEnd || undefined}
      className={cn("ui-scroller-button focus-ring", className)}
      onClick={() => scrollToEnd()}
      {...rest}
    >
      <ArrowDown aria-hidden="true" />
      {children ?? "Najnovije"}
    </button>
  );
}
