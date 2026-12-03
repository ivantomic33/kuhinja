"use client";

import {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type HTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import { cn } from "@/lib/utils/cn";
import { mergeRefs, useFloating, type FloatingAlign, type FloatingSide } from "./floating";
import "./ui-kit.css";

type MenuContext = {
  open: boolean;
  setOpen: (open: boolean) => void;
  close: () => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
  contentRef: RefObject<HTMLDivElement | null>;
  triggerId: string;
  contentId: string;
};

const Ctx = createContext<MenuContext | null>(null);

function useMenu() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("DropdownMenu parts must be inside <DropdownMenu>");
  return ctx;
}

const ITEM_SELECTOR = '[role="menuitem"]:not([aria-disabled="true"]):not(:disabled)';

function items(content: HTMLElement | null): HTMLElement[] {
  return content ? Array.from(content.querySelectorAll<HTMLElement>(ITEM_SELECTOR)) : [];
}

/**
 * Dropdown menu, API-shaped after shadcn/ui `dropdown-menu`:
 * `DropdownMenu` > `DropdownMenuTrigger` (one <button>) + `DropdownMenuContent` > `DropdownMenuItem`…
 * Built on the native popover API (top layer, light dismiss, Escape) with menu keyboard navigation.
 */
export function DropdownMenu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const triggerId = useId();
  const contentId = useId();
  const close = useCallback(() => {
    const el = contentRef.current;
    if (el?.matches(":popover-open")) el.hidePopover();
  }, []);
  return (
    <Ctx.Provider value={{ open, setOpen, close, triggerRef, contentRef, triggerId, contentId }}>{children}</Ctx.Provider>
  );
}

type TriggerChildProps = { ref?: Ref<HTMLButtonElement>; id?: string; onKeyDown?: (event: KeyboardEvent<HTMLButtonElement>) => void };

export function DropdownMenuTrigger({ children }: { children: ReactElement }) {
  const { open, triggerRef, contentRef, triggerId, contentId } = useMenu();
  const child = Children.only(children);
  if (!isValidElement<TriggerChildProps>(child)) return child;
  return cloneElement(child as ReactElement<Record<string, unknown>>, {
    ref: mergeRefs(triggerRef, child.props.ref),
    id: child.props.id ?? triggerId,
    popoverTarget: contentId,
    "aria-haspopup": "menu",
    "aria-expanded": open,
    "aria-controls": contentId,
    "data-state": open ? "open" : "closed",
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
      child.props.onKeyDown?.(event);
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const el = contentRef.current;
        if (el && !el.matches(":popover-open")) el.showPopover();
        const list = items(el);
        (event.key === "ArrowDown" ? list[0] : list.at(-1))?.focus();
      }
    },
  });
}

export type DropdownMenuContentProps = HTMLAttributes<HTMLDivElement> & {
  side?: FloatingSide;
  align?: FloatingAlign;
  sideOffset?: number;
};

export function DropdownMenuContent({ side = "bottom", align = "end", sideOffset = 6, className, children, onKeyDown, ...rest }: DropdownMenuContentProps) {
  const { open, setOpen, triggerRef, contentRef, triggerId, contentId } = useMenu();
  useFloating(open, triggerRef, contentRef, { side, align, offset: sideOffset });

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const onToggle = (event: Event) => {
      const next = (event as ToggleEvent).newState === "open";
      setOpen(next);
      if (next) {
        // Focus the first item when opened from the keyboard or pointer, like a native menu.
        requestAnimationFrame(() => { if (!el.contains(document.activeElement)) items(el)[0]?.focus(); });
      } else if (el.contains(document.activeElement) || document.activeElement === document.body) {
        triggerRef.current?.focus();
      }
    };
    el.addEventListener("toggle", onToggle);
    return () => el.removeEventListener("toggle", onToggle);
  }, [contentRef, setOpen, triggerRef]);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    onKeyDown?.(event);
    const list = items(contentRef.current);
    if (!list.length) return;
    const index = list.indexOf(document.activeElement as HTMLElement);
    let next: HTMLElement | undefined;
    if (event.key === "ArrowDown") next = list[(index + 1) % list.length];
    else if (event.key === "ArrowUp") next = list[(index - 1 + list.length) % list.length];
    else if (event.key === "Home") next = list[0];
    else if (event.key === "End") next = list.at(-1);
    else if (event.key === "Tab") { contentRef.current?.hidePopover(); return; }
    else if (event.key.length === 1 && /\S/.test(event.key)) {
      const key = event.key.toLocaleLowerCase("sr");
      const ordered = [...list.slice(index + 1), ...list.slice(0, index + 1)];
      next = ordered.find((item) => item.textContent?.trim().toLocaleLowerCase("sr").startsWith(key));
    }
    if (next) { event.preventDefault(); next.focus(); }
  }

  return (
    <div
      ref={contentRef}
      id={contentId}
      popover="auto"
      role="menu"
      aria-labelledby={triggerId}
      data-slot="dropdown-menu-content"
      className={cn("ui-pop ui-surface ui-menu", className)}
      onKeyDown={handleKeyDown}
      {...rest}
    >
      {children}
    </div>
  );
}

export type DropdownMenuItemProps = Omit<HTMLAttributes<HTMLElement>, "onSelect"> & {
  variant?: "default" | "destructive";
  disabled?: boolean;
  /** Runs on click/Enter. Call `event.preventDefault()` to keep the menu open. */
  onSelect?: (event: MouseEvent<HTMLElement>) => void;
  /** Render as another element, e.g. `<Link href="…" />`; props and children are merged in. */
  render?: ReactElement<{ className?: string; children?: ReactNode }>;
};

export function DropdownMenuItem({ variant = "default", disabled, onSelect, onClick, render, className, children, ...rest }: DropdownMenuItemProps) {
  const { close } = useMenu();
  const props = {
    ...rest,
    role: "menuitem",
    tabIndex: -1,
    "data-slot": "dropdown-menu-item",
    "data-variant": variant,
    "aria-disabled": disabled || undefined,
    className: cn("ui-menu-item", className),
    onClick: (event: MouseEvent<HTMLElement>) => {
      if (disabled) { event.preventDefault(); return; }
      onClick?.(event);
      onSelect?.(event);
      if (!event.defaultPrevented || render) close();
    },
  };
  if (render && isValidElement(render)) {
    return cloneElement(render, { ...props, className: cn(props.className, render.props.className), children: children ?? render.props.children } as Record<string, unknown>);
  }
  return <button type="button" {...props}>{children}</button>;
}

export function DropdownMenuLabel({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="dropdown-menu-label" className={cn("ui-menu-label", className)} {...rest} />;
}

export function DropdownMenuSeparator({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div role="separator" data-slot="dropdown-menu-separator" className={cn("ui-menu-sep", className)} {...rest} />;
}

export function DropdownMenuShortcut({ className, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return <span data-slot="dropdown-menu-shortcut" className={cn("ui-menu-trail ui-kbd", className)} {...rest} />;
}
