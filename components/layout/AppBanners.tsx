"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Info, Sparkles, TriangleAlert, X } from "lucide-react";
import { dismissBannerAction } from "@/lib/admin/banner-actions";
import { sr } from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";

export type AppBannerItem = {
  id: string;
  body: string;
  kind: "info" | "novo" | "upozorenje";
  link: string | null;
};

const ICON = { info: Info, novo: Sparkles, upozorenje: TriangleAlert } as const;

/** Admin-published banners for the user's effective plan (top of the kitchen app). */
export function AppBanners({ banners }: { banners: AppBannerItem[] }) {
  const [hidden, setHidden] = useState<string[]>([]);
  const [, startTransition] = useTransition();
  const visible = banners.filter((b) => !hidden.includes(b.id));
  if (visible.length === 0) return null;
  return (
    <div className="mb-4 flex flex-col gap-2">
      {visible.map((banner) => {
        const Icon = ICON[banner.kind] ?? Info;
        return (
          <div
            key={banner.id}
            role={banner.kind === "upozorenje" ? "alert" : "status"}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-xl border px-4 py-2 text-sm",
              banner.kind === "upozorenje" && "border-warning/40 bg-warning/10 text-text",
              banner.kind === "novo" && "border-accent/40 bg-accent/10 text-text",
              banner.kind === "info" && "border-border bg-surface-2 text-text",
            )}
          >
            <Icon
              className={cn("size-4 shrink-0", banner.kind === "upozorenje" ? "text-warning" : banner.kind === "novo" ? "text-accent" : "text-text-2")}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1">{banner.body}</span>
            {banner.link ? (
              <Link href={banner.link} className="focus-ring shrink-0 font-semibold text-accent hover:text-accent-hover">
                {sr.admin.obavestenja.look}
              </Link>
            ) : null}
            <button
              type="button"
              aria-label={sr.admin.obavestenja.dismiss}
              className="focus-ring inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-text-2 hover:bg-surface-3 hover:text-text"
              onClick={() => {
                setHidden((ids) => [...ids, banner.id]);
                startTransition(() => {
                  void dismissBannerAction({ id: banner.id });
                });
              }}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
