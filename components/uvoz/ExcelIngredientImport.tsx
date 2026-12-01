"use client";

import { useRef, useState, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { StatusChip } from "@/components/ui/Chip";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useToast } from "@/components/ui/Toast";
import { UsageStrip } from "@/components/ui/UsageStrip";
import { uvozPageSr as U } from "@/lib/i18n/uvoz-page";
import type { ImportPreviewRow, ImportStatus } from "@/lib/ingredients/excel-import";
import { formatDin } from "@/lib/utils/format";

type Preview = { rows: ImportPreviewRow[]; counts: Record<ImportStatus, number>; newSuppliers: string[]; max: number };

const CHIP: Record<ImportStatus, { tone: "ok" | "info" | "bad" | "neutral" | "warn"; label: string }> = {
  novo: { tone: "ok", label: U.chipNew },
  azurira: { tone: "info", label: U.chipUpdate },
  greska: { tone: "bad", label: U.chipError },
  isto: { tone: "neutral", label: U.chipSame },
  limit: { tone: "warn", label: U.chipLimit },
};


async function send(file: File, mode: "preview" | "commit") {
  const body = new FormData();
  body.set("file", file);
  body.set("mode", mode);
  const res = await fetch("/api/ingredients/import", { method: "POST", body, credentials: "same-origin" });
  const json = (await res.json().catch(() => null)) as { data?: unknown; error?: { message?: string } } | null;
  if (!res.ok || !json || json.error) throw new Error(json?.error?.message || U.failed);
  return json.data;
}

/** Sastojci import from Excel/CSV with a preview step (§9.10, D10). Never deletes. */
export function ExcelIngredientImport() {
  const router = useRouter();
  const { toast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);

  function pick(next: File | null) {
    setFile(next);
    setPreview(null);
    setError(null);
  }

  async function load() {
    if (!file) { input.current?.click(); return; }
    setBusy(true);
    setError(null);
    try {
      setPreview((await send(file, "preview")) as Preview);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : U.failed);
    } finally {
      setBusy(false);
    }
  }

  async function commit() {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const result = (await send(file, "commit")) as { created: number; updated: number; skipped: number };
      toast(`${U.done.replace("{a}", String(result.created)).replace("{b}", String(result.updated))}${result.skipped ? ` ${U.doneSkipped.replace("{n}", String(result.skipped))}` : ""}`, "success");
      pick(null);
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : U.failed);
    } finally {
      setBusy(false);
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDrag(false);
    pick(event.dataTransfer.files?.[0] ?? null);
  }

  const writable = preview ? preview.counts.novo + preview.counts.azurira : 0;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid gap-5">
        <section className="tb-cd" aria-labelledby="excel-card-title">
          <div className="tb-cd-h">
            <h2 id="excel-card-title">{U.excelCard}</h2>
            <div className="tb-seg2" role="group" aria-label={U.excelCard}>
              <button type="button" aria-pressed="true">{U.segmentIngredients}</button>
            </div>
          </div>
          <div className="tb-cd-b grid gap-4">
            <div
              role="button"
              tabIndex={0}
              aria-label={U.dropAria}
              className={`focus-ring grid min-h-[120px] place-items-center gap-2 rounded-[12px] border border-dashed px-4 py-6 text-center ${drag ? "border-accent bg-accent-soft" : "border-border-strong bg-surface-2/40 hover:border-accent/60"}`}
              onClick={() => input.current?.click()}
              onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); input.current?.click(); } }}
              onDragOver={(event) => { event.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={onDrop}
            >
              <span className="flex size-10 items-center justify-center rounded-[10px] bg-surface-3 text-text">
                {file ? <FileSpreadsheet className="size-5" aria-hidden="true" /> : <Upload className="size-5" aria-hidden="true" />}
              </span>
              <b className="text-ui-md">{file ? file.name : U.dropTitle}</b>
              <small className="text-ui-sm text-text-2">{U.dropHint}</small>
              <input
                ref={input}
                type="file"
                className="sr-only"
                tabIndex={-1}
                accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                onChange={(event) => pick(event.target.files?.[0] ?? null)}
              />
            </div>
            <div>
              <h3 className="mb-2 text-ui-xs font-semibold uppercase tracking-[0.06em] text-text-3">{U.columnsTitle}</h3>
              <table className="app-table">
                <thead>
                  <tr>
                    <th scope="col">{U.colInFile}</th>
                    <th scope="col">{U.colInApp}</th>
                  </tr>
                </thead>
                <tbody>
                  {U.columns.map(([col, meaning]) => (
                    <tr key={col}>
                      <td className="font-semibold text-text">{col}</td>
                      <td className="text-text-2">{meaning}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
          </div>
          <div className="tb-cd-f">
            <a href="/api/ingredients/import-template" className="tb-tl focus-ring no-underline">
              <Download aria-hidden="true" />{U.template}
            </a>
            <PrimaryButton leftIcon={<Upload aria-hidden="true" />} loading={busy && !preview} disabled={busy} onClick={() => void load()}>{U.load}</PrimaryButton>
          </div>
        </section>

        {preview ? (
          <section className="tp-card grid gap-3 p-4 sm:p-5" aria-live="polite">
            <div>
              <h2 className="text-ui-lg font-semibold">{U.previewTitle}</h2>
              <p className="text-ui-sm text-text-muted">
                {U.previewSummary.replace("{a}", String(preview.counts.novo)).replace("{b}", String(preview.counts.azurira)).replace("{c}", String(preview.counts.greska))}
                {preview.counts.isto ? ` · ${U.previewSame.replace("{n}", String(preview.counts.isto))}` : ""}
                {preview.counts.limit ? ` · ${U.previewLimit.replace("{n}", String(preview.counts.limit))}` : ""}
              </p>
              {preview.newSuppliers.length ? <p className="text-ui-sm text-text-muted">{U.newSuppliers.replace("{names}", preview.newSuppliers.join(", "))}</p> : null}
            </div>
            {preview.counts.limit ? <UsageStrip label="sastojaka" title={U.limitUpsellTitle} text={U.limitUpsellText} unlockPlan="starter" showMeter={false} /> : null}
            <div className="overflow-x-auto">
              <table className="table-cards min-w-full text-left text-sm">
                <thead className="border-b border-border text-text-muted">
                  <tr>
                    <th scope="col" className="px-2 py-2">{U.colLine}</th>
                    <th scope="col" className="px-2 py-2">{U.colName}</th>
                    <th scope="col" className="px-2 py-2">{U.colUnit}</th>
                    <th scope="col" className="px-2 py-2 text-right">{U.colPrice}</th>
                    <th scope="col" className="px-2 py-2">{U.colSupplier}</th>
                    <th scope="col" className="px-2 py-2">{U.colStatus}</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((row) => (
                    <tr key={row.line} className="border-t border-border/70">
                      <td className="px-2 py-2 tabular-nums text-text-muted"><span className="card-field-label">{U.colLine}</span>{row.line}</td>
                      <td className="px-2 py-2"><span className="card-field-label">{U.colName}</span>{row.name || "—"}{row.error ? <small className="block text-danger">{row.error}</small> : null}</td>
                      <td className="px-2 py-2"><span className="card-field-label">{U.colUnit}</span>{row.unit || "—"}</td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        <span className="card-field-label">{U.colPrice}</span>
                        {row.price == null ? "—" : formatDin(row.price)}
                        {row.status === "azurira" && row.oldPrice != null ? <small className="block text-text-muted">bilo {formatDin(row.oldPrice)}</small> : null}
                      </td>
                      <td className="px-2 py-2"><span className="card-field-label">{U.colSupplier}</span>{row.supplier ?? "—"}</td>
                      <td className="px-2 py-2"><span className="card-field-label">{U.colStatus}</span><StatusChip tone={CHIP[row.status].tone}>{CHIP[row.status].label}</StatusChip></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {preview.rows.length >= 500 ? <p className="mt-2 text-ui-xs text-text-muted">{U.showFirst.replace("{n}", "500")}</p> : null}
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
              <PrimaryButton variant="ghost" disabled={busy} onClick={() => setPreview(null)}>{U.cancel}</PrimaryButton>
              <PrimaryButton loading={busy} disabled={busy || writable === 0} onClick={() => void commit()}>{U.commit.replace("{n}", String(writable))}</PrimaryButton>
            </div>
          </section>
        ) : null}
      </div>
      <aside className="tb-cd h-fit" aria-labelledby="excel-how-title">
        <div className="tb-cd-h">
          <h2 id="excel-how-title">{U.howTitle}</h2>
        </div>
        <ol className="tb-cd-b grid list-decimal gap-2 !pl-10 text-ui-sm text-text-2">
          {U.how.map((line) => <li key={line}>{line}</li>)}
        </ol>
      </aside>
    </div>
  );
}
