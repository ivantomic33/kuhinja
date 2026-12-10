"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Download, Upload } from "lucide-react";
import { StatusChip } from "@/components/ui/Chip";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useToast } from "@/components/ui/Toast";
import { UsageStrip } from "@/components/ui/UsageStrip";
import { ImportDropzone, ImportSpec } from "@/components/uvoz/ImportParts";
import { uvozPageSr as U } from "@/lib/i18n/uvoz-page";
import type { RecipeImportRecipe, RecipeImportStatus } from "@/lib/recipes/excel-import";
import { formatDin } from "@/lib/utils/format";

type PreviewRecipe = RecipeImportRecipe;
type Preview = { recipes: PreviewRecipe[]; counts: Record<RecipeImportStatus, number>; lineErrors: number };

const CHIP: Record<RecipeImportStatus, { tone: "ok" | "bad" | "neutral" | "warn"; label: string }> = {
  novo: { tone: "ok", label: U.chipNew },
  postoji: { tone: "neutral", label: U.recipeChipExists },
  greska: { tone: "bad", label: U.chipError },
  limit: { tone: "warn", label: U.chipLimit },
};

async function send(file: File, mode: "preview" | "commit") {
  const body = new FormData();
  body.set("file", file);
  body.set("mode", mode);
  const res = await fetch("/api/recipes/import", { method: "POST", body, credentials: "same-origin" });
  const json = (await res.json().catch(() => null)) as { data?: unknown; error?: { message?: string } } | null;
  if (!res.ok || !json || json.error) throw new Error(json?.error?.message || U.failed);
  return json.data;
}

/** Recepti import from Excel/CSV with a preview step (§9.10). Skips existing recipes, never deletes. */
export function ExcelRecipeImport({ switcher }: { switcher: ReactNode }) {
  const router = useRouter();
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function pick(next: File | null) {
    setFile(next);
    setPreview(null);
    setError(null);
  }

  async function run(mode: "preview" | "commit") {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === "preview") {
        setPreview((await send(file, "preview")) as Preview);
      } else {
        const result = (await send(file, "commit")) as { created: number; skipped: number };
        toast(`${U.recipeDone.replace("{a}", String(result.created))}${result.skipped ? ` ${U.doneSkipped.replace("{n}", String(result.skipped))}` : ""}`, "success");
        pick(null);
        router.refresh();
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : U.failed);
    } finally {
      setBusy(false);
    }
  }

  const writable = preview?.counts.novo ?? 0;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid gap-5">
        <section className="tb-cd" aria-labelledby="excel-card-title">
          <div className="tb-cd-h">
            <h2 id="excel-card-title">{U.excelCard}</h2>
            {switcher}
          </div>
          <div className="tb-cd-b grid gap-4">
            <ImportDropzone file={file} onPick={pick} />
            <ImportSpec columns={U.recipeColumns} rules={U.recipeRules} example={U.recipeExample} />
            {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
          </div>
          <div className="tb-cd-f">
            <a href="/api/recipes/import-template" className="tb-tl focus-ring no-underline">
              <Download aria-hidden="true" />{U.recipeTemplate}
            </a>
            <PrimaryButton leftIcon={<Upload aria-hidden="true" />} loading={busy && !preview} disabled={busy || !file} onClick={() => void run("preview")}>{U.load}</PrimaryButton>
          </div>
        </section>

        {preview ? (
          <section className="tp-card grid gap-3 p-4 sm:p-5" aria-live="polite">
            <div>
              <h2 className="text-ui-lg font-semibold">{U.previewTitle}</h2>
              <p className="text-ui-sm text-text-muted">
                {U.recipePreviewSummary.replace("{a}", String(preview.counts.novo)).replace("{b}", String(preview.counts.postoji)).replace("{c}", String(preview.counts.greska))}
                {preview.counts.limit ? ` · ${U.previewLimit.replace("{n}", String(preview.counts.limit))}` : ""}
                {preview.lineErrors ? ` · ${U.recipeLinesErrors.replace("{n}", String(preview.lineErrors))}` : ""}
              </p>
            </div>
            {preview.counts.limit ? <UsageStrip label="recepata" title={U.recipeLimitTitle} text={U.recipeLimitText} unlockPlan="pro" showMeter={false} /> : null}
            <ul className="grid gap-3">
              {preview.recipes.map((recipe) => (
                <li key={`${recipe.line}-${recipe.name}`} className="rounded-[10px] border border-border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <b className="text-ui-md">{recipe.name || "—"}</b>
                      <small className="ml-2 text-ui-sm text-text-muted">
                        {U.colLine} {recipe.line} · {U.colPortions}: {recipe.portions ?? "—"}
                        {recipe.sellingPrice ? ` · ${formatDin(recipe.sellingPrice)}` : ""}
                      </small>
                      {recipe.error ? <small className="block text-danger">{recipe.error}</small> : null}
                    </div>
                    <StatusChip tone={CHIP[recipe.status].tone}>{CHIP[recipe.status].label}</StatusChip>
                  </div>
                  <div className="mt-2 overflow-x-auto">
                    <table className="table-cards min-w-full text-left text-sm">
                      <thead className="border-b border-border text-text-muted">
                        <tr>
                          <th scope="col" className="px-2 py-1.5">{U.colLine}</th>
                          <th scope="col" className="px-2 py-1.5">{U.colName}</th>
                          <th scope="col" className="px-2 py-1.5 text-right">{U.colQty}</th>
                          <th scope="col" className="px-2 py-1.5">{U.colUnit}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recipe.lines.map((line) => (
                          <tr key={line.line} className="border-t border-border/70">
                            <td className="px-2 py-1.5 tabular-nums text-text-muted"><span className="card-field-label">{U.colLine}</span>{line.line}</td>
                            <td className="px-2 py-1.5"><span className="card-field-label">{U.colName}</span>{line.ingredient || "—"}{line.error ? <small className="block text-danger">{line.error}</small> : null}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums"><span className="card-field-label">{U.colQty}</span>{line.quantity == null ? "—" : line.quantity.toLocaleString("sr-Latn-RS")}</td>
                            <td className="px-2 py-1.5"><span className="card-field-label">{U.colUnit}</span>{line.unit || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </li>
              ))}
            </ul>
            {preview.recipes.length >= 300 ? <p className="text-ui-xs text-text-muted">{U.showFirst.replace("{n}", "300")}</p> : null}
            <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
              <PrimaryButton variant="ghost" disabled={busy} onClick={() => setPreview(null)}>{U.cancel}</PrimaryButton>
              <PrimaryButton loading={busy} disabled={busy || writable === 0} onClick={() => void run("commit")}>{U.recipeCommit.replace("{n}", String(writable))}</PrimaryButton>
            </div>
          </section>
        ) : null}
      </div>
      <aside className="tb-cd h-fit" aria-labelledby="excel-how-title">
        <div className="tb-cd-h">
          <h2 id="excel-how-title">{U.howTitle}</h2>
        </div>
        <ol className="tb-cd-b grid list-decimal gap-2 !pl-10 text-ui-sm text-text-2">
          {U.recipeHow.map((line) => <li key={line}>{line}</li>)}
        </ol>
      </aside>
    </div>
  );
}
