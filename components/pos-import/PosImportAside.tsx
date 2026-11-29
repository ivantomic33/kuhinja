"use client";

import { useState } from "react";
import { FileDown, History, RotateCcw } from "lucide-react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useToast } from "@/components/ui/Toast";
import {
  undoPosImport,
  type PosImportListItem,
} from "@/lib/pos-import/actions";
import { formatSaleDateDisplay } from "@/lib/pos-import/date";
import { posImportSr as t } from "@/lib/i18n/pos-import";
import { cn } from "@/lib/utils/cn";

export type PosImportAsideProps = {
  workspaceId: string | null;
  recent: PosImportListItem[];
  onRecentChange?: (next: PosImportListItem[]) => void;
  className?: string;
};

export function PosImportAside({
  workspaceId,
  recent,
  onRecentChange,
  className,
}: PosImportAsideProps) {
  const { toast } = useToast();
  const [undoingId, setUndoingId] = useState<string | null>(null);

  const handleUndo = async (item: PosImportListItem) => {
    if (!workspaceId || item.status !== "applied" || undoingId) return;
    setUndoingId(item.id);
    try {
      const result = await undoPosImport({
        workspaceId,
        importId: item.id,
      });
      if ("error" in result) {
        toast(result.error.message || t.recentUndoError, "danger");
        return;
      }
      const next = recent.map((row) =>
        row.id === item.id
          ? {
              ...row,
              status: "undone" as const,
              undoneAt: new Date().toISOString(),
            }
          : row,
      );
      onRecentChange?.(next);
      toast(t.recentUndoSuccess, "success");
    } catch {
      toast(t.recentUndoError, "danger");
    } finally {
      setUndoingId(null);
    }
  };

  return (
    <aside className={cn("grid gap-4", className)}>
      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-4">
        <div className="mb-3 flex items-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-xl bg-surface-2 text-text-2">
            <FileDown className="size-4" aria-hidden="true" />
          </span>
          <h2 className="text-ui-md font-semibold text-text">{t.howToTitle}</h2>
        </div>
        <p className="mb-3 text-ui-sm text-text-2">{t.howToBody}</p>
        <ul className="grid gap-2 text-ui-sm text-text-2">
          <li className="flex gap-2">
            <span aria-hidden="true" className="text-accent">
              •
            </span>
            <span>{t.howToTip1}</span>
          </li>
          <li className="flex gap-2">
            <span aria-hidden="true" className="text-accent">
              •
            </span>
            <span>{t.howToTip2}</span>
          </li>
          <li className="flex gap-2">
            <span aria-hidden="true" className="text-accent">
              •
            </span>
            <span>{t.howToTip3}</span>
          </li>
        </ul>
      </section>

      <section className="rounded-[var(--radius-card)] border border-border bg-surface p-4">
        <div className="mb-3 flex items-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-xl bg-surface-2 text-text-2">
            <History className="size-4" aria-hidden="true" />
          </span>
          <h2 className="text-ui-md font-semibold text-text">{t.recentTitle}</h2>
        </div>

        {recent.length === 0 ? (
          <p className="text-ui-sm text-text-2">{t.recentEmpty}</p>
        ) : (
          <ul className="grid gap-2">
            {recent.map((item) => {
              const applied = item.status === "applied";
              return (
                <li
                  key={item.id}
                  className={cn(
                    "rounded-xl border border-border bg-surface-2 px-3 py-2",
                    !applied && "opacity-70",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-ui-sm font-medium text-text">
                        {item.fileName}
                      </p>
                      <p className="mt-0.5 text-ui-xs text-text-3">
                        {formatSaleDateDisplay(item.saleDate)}
                        {" · "}
                        {t.recentLines(item.lineCount)}
                        {" · "}
                        {applied ? t.recentApplied : t.recentUndone}
                      </p>
                    </div>
                    {applied ? (
                      <PrimaryButton
                        type="button"
                        variant="ghost"
                        className="h-9 shrink-0 px-2 text-ui-xs"
                        loading={undoingId === item.id}
                        disabled={undoingId != null}
                        onClick={() => {
                          void handleUndo(item);
                        }}
                      >
                        <RotateCcw className="size-3.5" aria-hidden="true" />
                        <span className="sr-only sm:not-sr-only sm:ml-1">
                          {undoingId === item.id
                            ? t.recentUndoing
                            : t.recentUndo}
                        </span>
                      </PrimaryButton>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </aside>
  );
}
