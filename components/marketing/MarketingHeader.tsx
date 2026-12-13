"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { LogoMark } from "@/components/brand/LogoMark";
import { useDialogFocus } from "@/components/ui/useDialogFocus";
import { APP_NAME } from "@/lib/config/app";
import { cn } from "@/lib/utils/cn";

const SPY_IDS = ["funkcije", "kako-radi", "paketi"];

type MarketingHeaderProps = {
  variant?: "landing" | "premium";
};

export function MarketingHeader({ variant = "landing" }: MarketingHeaderProps) {
  const [open, setOpen] = useState(false);
  // Transparent over the hero; dark glass once the page scrolls.
  const [scrolled, setScrolled] = useState(false);
  const [section, setSection] = useState<string | null>(null);
  const pathname = usePathname();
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

  // Scroll-spy for the landing page sections the nav points at.
  useEffect(() => {
    if (pathname !== "/") return;
    const targets = SPY_IDS.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => el !== null);
    if (targets.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setSection(entry.target.id);
          else setSection((current) => (current === entry.target.id ? null : current));
        }
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      if (window.matchMedia("(min-width: 1024px)").matches) close();
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open]);

  const navLinkClass =
    "focus-ring relative inline-flex min-h-11 items-center whitespace-nowrap rounded-md px-3 py-2 text-sm text-text-2 transition-colors hover:text-text data-[active]:text-text after:pointer-events-none after:absolute after:inset-x-3 after:bottom-1.5 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-accent after:transition-transform after:duration-300 hover:after:scale-x-100 data-[active]:after:scale-x-100 motion-reduce:after:transition-none";

  const navItems = [
    { href: "/#funkcije", label: "Funkcije", spy: "funkcije" },
    { href: "/#kako-radi", label: "Kako radi", spy: "kako-radi" },
    { href: variant === "premium" ? "#plans" : "/premium", label: "Paketi", spy: "paketi" },
    { href: "/faq", label: "Česta pitanja", spy: null },
  ];

  const navLinks = navItems.map(({ href, label, spy }) => {
    const active = (spy !== null && section === spy) || (href === "/faq" && pathname === "/faq");
    return (
      <Link
        key={href}
        href={href}
        className={navLinkClass}
        data-active={active || undefined}
        aria-current={active ? (spy ? "location" : "page") : undefined}
        onClick={close}
      >
        {label}
      </Link>
    );
  });

  return (
    <header
      data-scrolled={scrolled || undefined}
      className={cn(
        "sticky top-0 z-50 border-b transition-[background-color,border-color,backdrop-filter] duration-300 motion-reduce:transition-none",
        scrolled || open
          ? "border-white/8 bg-[#08090c]/80 backdrop-blur-xl backdrop-saturate-150"
          : "border-transparent bg-transparent",
      )}
    >
      <div
        className={cn(
          "page-gutter mx-auto flex max-w-app items-center justify-between gap-3 transition-[height] duration-300 motion-reduce:transition-none",
          scrolled ? "h-16" : "h-16 lg:h-20",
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
              className="focus-ring ml-3 inline-flex min-h-11 items-center rounded-full px-4 py-2 text-sm font-semibold text-text transition-colors hover:text-accent"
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
            className="focus-ring ml-1 inline-flex min-h-11 items-center rounded-full bg-accent px-5 py-2 text-sm font-semibold text-accent-ink shadow-[0_8px_24px_-8px_rgba(255,117,24,0.6)] transition-[background-color,box-shadow] hover:bg-accent-hover hover:shadow-[0_10px_32px_-6px_rgba(255,117,24,0.75)]"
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
          className="focus-ring flex size-11 items-center justify-center rounded-full border border-white/10 bg-white/5 text-text lg:hidden"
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
          "border-t border-white/8 outline-none lg:hidden",
          open ? "block" : "hidden",
        )}
      >
        <nav className="page-gutter mx-auto flex max-w-app flex-col gap-1 py-4" aria-label="Mobilna navigacija">
          {navLinks}
          <Link
            href="/login"
            prefetch={false}
            onClick={close}
            className="focus-ring mt-3 inline-flex min-h-11 items-center justify-center rounded-full border border-white/12 px-4 py-2 text-sm font-semibold"
          >
            Prijava
          </Link>
          <Link
            href="/register"
            prefetch={false}
            onClick={close}
            className="focus-ring mt-2 inline-flex min-h-11 items-center justify-center rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-ink"
          >
            Započni besplatno
          </Link>
        </nav>
      </div>
    </header>
  );
}
