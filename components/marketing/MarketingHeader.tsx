"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { LogoMark } from "@/components/brand/LogoMark";
import { useDialogFocus } from "@/components/ui/useDialogFocus";
import { APP_NAME } from "@/lib/config/app";
import { cn } from "@/lib/utils/cn";

type MarketingHeaderProps = {
  variant?: "landing" | "premium";
};

export function MarketingHeader({ variant = "landing" }: MarketingHeaderProps) {
  const [open, setOpen] = useState(false);
  // From md up the bar shrinks into a floating pill once the page scrolls.
  const [scrolled, setScrolled] = useState(false);
  const menuId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const close = () => setOpen(false);

  useDialogFocus({
    open,
    onClose: close,
    panelRef: menuRef,
    returnFocusRef: buttonRef,
    lockScroll: true,
  });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      if (window.matchMedia("(min-width: 1024px)").matches) close();
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open]);

  const navLinkClass =
    "focus-ring inline-flex min-h-11 items-center whitespace-nowrap rounded-md px-3 py-2 text-sm text-text-2 hover:text-text";

  const navLinks = (
    <>
      <Link href="/#funkcije" className={navLinkClass} onClick={close}>
        Funkcije
      </Link>
      {/* Not launched yet: label with an "Uskoro" tag instead of a link. */}
      <span aria-disabled="true" className={cn(navLinkClass, "cursor-not-allowed gap-2 opacity-70 hover:text-text-2")}>
        Rezervacije
        <span className="tp-lock">Uskoro</span>
      </span>
      <Link href="/kako-poceti" className={navLinkClass} onClick={close}>
        Kako početi
      </Link>
      <Link href={variant === "premium" ? "#plans" : "/premium"} className={navLinkClass} onClick={close}>
        Paketi
      </Link>
      <Link href="/faq" className={navLinkClass} onClick={close}>
        Česta pitanja
      </Link>
    </>
  );

  return (
    <header
      data-scrolled={scrolled || undefined}
      className={cn(
        "sticky top-0 z-50 border-b backdrop-blur-md transition-[background-color,border-color] duration-300 motion-reduce:transition-none md:h-16",
        scrolled
          ? "border-border bg-background/95 md:border-transparent md:bg-transparent md:backdrop-blur-none"
          : "border-border bg-background/95",
      )}
    >
      <div
        className={cn(
          "page-gutter mx-auto flex h-16 max-w-app items-center justify-between gap-3 border border-transparent transition-[max-width,margin,height,background-color,border-color,box-shadow,border-radius] duration-500 ease-[var(--ease-out)] motion-reduce:transition-none",
          scrolled &&
            "md:mt-2 md:h-14 md:max-w-5xl md:rounded-full md:border-border-strong/70 md:bg-surface/75 md:shadow-[0_12px_40px_-12px_rgb(0_0_0/0.8),inset_0_1px_0_color-mix(in_srgb,var(--text)_6%,transparent)] md:backdrop-blur-xl",
        )}
      >
        <Link
          href="/"
          aria-label={`${APP_NAME}, početna`}
          className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md font-semibold text-text"
        >
          <LogoMark className="size-9" />
          {APP_NAME}
        </Link>

        <nav className="hidden items-center gap-1 whitespace-nowrap lg:flex" aria-label="Glavna navigacija">
          {navLinks}
          {variant === "landing" ? (
            <Link
              href="/login"
              prefetch={false}
              className="focus-ring ml-2 inline-flex min-h-11 items-center rounded-md border border-border-strong px-4 py-2 text-sm font-semibold text-text"
            >
              Prijava
            </Link>
          ) : (
            <Link
              href="/login"
              prefetch={false}
              className="focus-ring ml-2 inline-flex min-h-11 items-center rounded-md px-3 py-2 text-sm font-semibold text-text-2 hover:underline"
            >
              Prijava
            </Link>
          )}
          <Link
            href="/register"
            prefetch={false}
            className="focus-ring ml-1 inline-flex min-h-11 items-center rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-ink hover:bg-accent-hover"
          >
            Započni besplatno
          </Link>
        </nav>

        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-label={open ? "Zatvori meni" : "Otvori meni"}
          aria-expanded={open}
          aria-controls={menuId}
          className="focus-ring flex size-11 items-center justify-center rounded-md border border-border-strong lg:hidden"
        >
          {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
        </button>
      </div>

      <div
        id={menuId}
        ref={menuRef}
        tabIndex={-1}
        hidden={!open}
        className={cn(
          "border-b border-border bg-background outline-none lg:hidden",
          open ? "block" : "hidden",
        )}
      >
        <nav className="page-gutter mx-auto flex max-w-app flex-col gap-1 py-4" aria-label="Mobilna navigacija">
          {navLinks}
          <Link
            href="/login"
            prefetch={false}
            onClick={close}
            className="focus-ring mt-2 inline-flex min-h-11 items-center justify-center rounded-md border border-border-strong px-4 py-2 text-sm font-semibold"
          >
            Prijava
          </Link>
          <Link
            href="/register"
            prefetch={false}
            onClick={close}
            className="focus-ring mt-1 inline-flex min-h-11 items-center justify-center rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-ink"
          >
            Započni besplatno
          </Link>
        </nav>
      </div>
    </header>
  );
}
