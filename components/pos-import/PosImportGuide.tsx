import { ChevronDown, Download, FileSpreadsheet, Lightbulb } from "lucide-react";
import { posImportSr as t } from "@/lib/i18n/pos-import";

const csv = t.guideExample.map((row) => row.join(";")).join("\r\n");
// BOM so Excel opens č/ć/š/ž correctly.
const csvHref = `data:text/csv;charset=utf-8,${encodeURIComponent(String.fromCharCode(0xfeff) + csv)}`;

/** Uvoz iz kase: collapsible "what should the file look like" tutorial. */
export function PosImportGuide() {
  const [head, ...rows] = t.guideExample;
  return (
    <details data-spotlight className="tb-cd fx-spot-border group overflow-hidden" open>
      <summary className="focus-ring flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="tb-ic" aria-hidden="true"><FileSpreadsheet /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-ui-md font-semibold text-text">{t.guideTitle}</span>
          <span className="block text-ui-xs text-text-3">{t.guideLead}</span>
        </span>
        <ChevronDown className="size-5 shrink-0 text-text-3 motion-safe:transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>

      <div className="grid gap-5 border-t border-border px-4 py-4 sm:px-5 lg:grid-cols-2">
        <div className="grid content-start gap-4">
          <ol className="grid gap-2.5">
            {t.guideSteps.map((step, index) => (
              <li key={step} className="flex gap-3 text-ui-sm text-text-2">
                <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-ui-xs font-bold text-accent" aria-hidden="true">{index + 1}</span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>

          <div>
            <h3 className="mb-2 text-ui-xs font-semibold uppercase tracking-wide text-text-3">{t.guideColsTitle}</h3>
            <div className="overflow-x-auto rounded-[12px] border border-border">
              <table className="min-w-full text-left text-ui-sm">
                <thead className="bg-surface-2 text-ui-xs text-text-3">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-semibold">{t.guideColName}</th>
                    <th scope="col" className="px-3 py-2 font-semibold">{t.guideColNames}</th>
                  </tr>
                </thead>
                <tbody>
                  {t.guideCols.map((col) => (
                    <tr key={col.field} className="border-t border-border">
                      <td className="whitespace-nowrap px-3 py-2 align-top">
                        <b className="text-text">{col.field}</b>{" "}
                        <span className={col.required ? "text-ui-xs font-semibold text-accent" : "text-ui-xs text-text-3"}>
                          {col.required ? t.guideRequired : t.guideOptional}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono text-ui-xs text-text-2">{col.names}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="grid content-start gap-4">
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-ui-xs font-semibold uppercase tracking-wide text-text-3">{t.guideExampleTitle}</h3>
              <a
                href={csvHref}
                download="foodrino-primer-prodaje.csv"
                className="focus-ring inline-flex min-h-9 items-center gap-1.5 rounded-[10px] border border-border-strong px-3 text-ui-xs font-semibold text-text no-underline hover:bg-surface-2"
              >
                <Download className="size-3.5" aria-hidden="true" />{t.guideDownload}
              </a>
            </div>
            <div className="overflow-x-auto rounded-[12px] border border-border bg-surface-2">
              <table className="min-w-full font-mono text-ui-xs">
                <thead>
                  <tr className="bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-text">
                    <th scope="col" className="w-8 border-r border-border px-2 py-1.5 text-text-3" aria-hidden="true" />
                    {head.map((cell) => <th key={cell} scope="col" className="border-r border-border px-3 py-1.5 text-left font-semibold last:border-r-0">{cell}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, index) => (
                    <tr key={row[0]} className="border-t border-border">
                      <td className="border-r border-border px-2 py-1.5 text-center text-text-3" aria-hidden="true">{index + 2}</td>
                      {row.map((cell, i) => <td key={i} className="border-r border-border px-3 py-1.5 text-text-2 last:border-r-0">{cell}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-[12px] border border-dashed border-border-strong p-3">
            <h3 className="mb-2 flex items-center gap-1.5 text-ui-xs font-semibold uppercase tracking-wide text-text-3">
              <Lightbulb className="size-3.5 text-accent" aria-hidden="true" />{t.guideTipsTitle}
            </h3>
            <ul className="grid list-disc gap-1.5 pl-5 text-ui-sm text-text-2">
              {[t.howToTip1, t.howToTip2, t.howToTip3, t.guideTip4, t.guideTip5].map((tip) => <li key={tip}>{tip}</li>)}
            </ul>
          </div>
        </div>
      </div>
    </details>
  );
}
