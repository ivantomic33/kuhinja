"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, GraduationCap, X } from "lucide-react";
import { tutorialPromoCopy as copy } from "@/content/tutorial-promo";
import { TUTORIAL_PATH } from "@/lib/tutorial/paths";

export const TUTORIAL_PROMO_DISMISS_KEY = "treuplate:tutorial-promo-dismissed";
const DISMISS_KEY = TUTORIAL_PROMO_DISMISS_KEY;

/** Dismissible "Nov si ovde?" card that points new users to /tutorijal. */
export function TutorialPromo() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      setVisible(localStorage.getItem(DISMISS_KEY) !== "1");
    } catch {
      setVisible(true);
    }
  }, []);

  if (!visible) return null;

  function dismiss() {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* ignore blocked storage */
    }
    setVisible(false);
  }

  return (
    <aside aria-label={copy.promoTitle} className="tp-upsell">
      <div className="flex min-w-[220px] flex-1 items-start gap-3">
        <span className="tp-upsell-icon" aria-hidden="true"><GraduationCap className="size-[18px]" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-text">{copy.promoTitle}</p>
          <p className="text-sm text-text-2">{copy.promoText}</p>
        </div>
      </div>
      <div className="flex items-center gap-1 max-[719px]:w-full">
        <Link
          href={TUTORIAL_PATH}
          className="focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] border border-[var(--accent-line)] bg-[var(--accent-soft)] px-3.5 text-sm font-semibold text-accent no-underline max-[719px]:flex-1"
        >
          {copy.promoCta}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
        <button
          type="button"
          onClick={dismiss}
          aria-label={copy.promoDismiss}
          className="focus-ring inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] text-muted hover:bg-surface-2 hover:text-text"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
