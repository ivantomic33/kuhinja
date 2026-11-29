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
    if (!open) return;
    const onResize = () => {
      if (window.matchMedia("(min-width: 768px)").matches) close();
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open]);

  const navLinkClass =
    "focus-ring inline-flex min-h-11 items-center rounded-md px-3 py-2 text-sm text-text-2 hover:text-text";

  const navLinks = (
    <>
      <Link href={variant === "premium" ? "/#funkcije" : "#funkcije"} className={navLinkClass} onClick={close}>
        Funkcije
      </Link>
      <Link href={variant === "premium" ? "/#kako-poceti" : "#kako-poceti"} className={navLinkClass} onClick={close}>
        Kako početi
      </Link>
      <Link href={variant === "premium" ? "#plans" : "/#paketi"} className={navLinkClass} onClick={close}>
        Paketi
      </Link>
      <Link href="/faq" className={navLinkClass} onClick={close}>
        FAQ
      </Link>
    </>
  );

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-[rgba(11,11,14,0.92)] backdrop-blur-md">
      <div className="page-gutter mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-3 md:h-16">
        <Link
          href="/"
          aria-label="TreuPlate početna"
          className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md font-semibold text-text"
        >
          <LogoMark className="size-9" />
          {APP_NAME}
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Glavna navigacija">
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
          className="focus-ring flex size-11 items-center justify-center rounded-md border border-border-strong md:hidden"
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
          "border-b border-border bg-background outline-none md:hidden",
          open ? "block" : "hidden",
        )}
      >
        <nav className="page-gutter mx-auto flex max-w-7xl flex-col gap-1 py-4" aria-label="Mobilna navigacija">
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
