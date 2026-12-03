"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { StatusChip } from "@/components/ui/Chip";
import { useToast } from "@/components/ui/Toast";
import {
  undoPosImport,
  type PosImportListItem,
} from "@/lib/pos-import/actions";
import { formatSaleDateDisplay } from "@/lib/pos-import/date";
import { posImportSr as t } from "@/lib/i18n/pos-import";
import { cn } from "@/lib/utils/cn";
import { Tooltip } from "@/components/ui/Tooltip";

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
    <aside className={cn("grid content-start gap-4", className)}>
      <section className="tb-cd" aria-labelledby="pos-recent-title">
        <div className="tb-cd-h">
          <h2 id="pos-recent-title">{t.recentTitle}</h2>
        </div>

        {recent.length === 0 ? (
          <p className="tb-cd-b text-ui-sm text-text-2">{t.recentEmpty}</p>
        ) : (
          <ul className="tb-lst">
            {recent.map((item) => {
              const applied = item.status === "applied";
              return (
                <li key={item.id} className={cn(!applied && "opacity-70")}>
                  <span className="tb-nm" title={item.fileName}>
                    <b>{formatSaleDateDisplay(item.saleDate)}</b>
                    <small>{t.rowsLabel(item.lineCount)}</small>
                  </span>
                  <StatusChip tone={applied ? "ok" : "neutral"}>
                    {applied ? t.recentApplied : t.recentUndone}
                  </StatusChip>
                  {applied ? (
                    <Tooltip content={t.recentUndo}>
                    <button
                      type="button"
                      className="icon-btn shrink-0"
                      aria-label={`${t.recentUndo}: ${formatSaleDateDisplay(item.saleDate)}`}
                      disabled={undoingId != null}
                      aria-busy={undoingId === item.id || undefined}
                      onClick={() => {
                        void handleUndo(item);
                      }}
                    >
                      <RotateCcw className="size-4" aria-hidden="true" />
                    </button>
                    </Tooltip>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </aside>
  );
}
