"use client";

import { useRef, useState, type ReactNode } from "react";
import { FileSpreadsheet, Upload } from "lucide-react";
import { uvozPageSr as U } from "@/lib/i18n/uvoz-page";

const H3 = "mb-2 text-ui-xs font-semibold uppercase tracking-[0.06em] text-text-3";

/** "Kako tabela treba da izgleda": columns (required/optional), format rules and a sample table. */
export function ImportSpec({
  columns,
  rules,
  example,
}: {
  columns: ReadonlyArray<readonly [string, boolean, string]>;
  rules: readonly string[];
  example: { head: readonly string[]; rows: ReadonlyArray<readonly string[]> };
}) {
  return (
    <div className="grid min-w-0 gap-4">
      <div className="min-w-0">
        <h3 className={H3}>{U.specColumns}</h3>
        <div className="overflow-x-auto">
          <table className="app-table">
            <thead>
              <tr>
                <th scope="col">{U.colInFile}</th>
                <th scope="col">{U.colRequired}</th>
                <th scope="col">{U.colMeaning}</th>
              </tr>
            </thead>
            <tbody>
              {columns.map(([col, required, meaning]) => (
                <tr key={col}>
                  <td className="whitespace-nowrap font-semibold text-text">{col}</td>
                  <td className={required ? "font-semibold text-text" : "text-text-3"}>{required ? U.required : U.optional}</td>
                  <td className="text-text-2">{meaning}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="min-w-0">
        <h3 className={H3}>{U.specExample}</h3>
        <div className="overflow-x-auto">
          <table className="app-table">
            <thead>
              <tr>{example.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr>
            </thead>
            <tbody>
              {example.rows.map((row, i) => (
                <tr key={i}>{row.map((cell, j) => <td key={j} className="whitespace-nowrap text-text-2">{cell}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div>
        <h3 className={H3}>{U.specRules}</h3>
        <ul className="grid list-disc gap-1.5 pl-5 text-ui-sm text-text-2">
          {[...rules, ...U.rulesCommon].map((line) => <li key={line}>{line}</li>)}
        </ul>
      </div>
    </div>
  );
}

/** Click or drop an .xlsx/.csv file. */
export function ImportDropzone({ file, onPick }: { file: File | null; onPick: (file: File | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={U.dropAria}
      className={`focus-ring grid min-h-[120px] place-items-center gap-2 rounded-[12px] border border-dashed px-4 py-6 text-center ${drag ? "border-accent bg-accent-soft" : "border-border-strong bg-surface-2/40 hover:border-accent/60"}`}
      onClick={() => input.current?.click()}
      onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); input.current?.click(); } }}
      onDragOver={(event) => { event.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(event) => { event.preventDefault(); setDrag(false); onPick(event.dataTransfer.files?.[0] ?? null); }}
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
        onChange={(event) => { onPick(event.target.files?.[0] ?? null); event.target.value = ""; }}
      />
    </div>
  );
}

export type ImportKind = "sastojci" | "recepti";

/** Sastojci | Recepti switch shown in the card header. */
export function ImportKindSwitch({ value, onChange }: { value: ImportKind; onChange: (next: ImportKind) => void }): ReactNode {
  return (
    <div className="tb-seg2" role="group" aria-label={U.segmentAria}>
      <button type="button" aria-pressed={value === "sastojci"} onClick={() => onChange("sastojci")}>{U.segmentIngredients}</button>
      <button type="button" aria-pressed={value === "recepti"} onClick={() => onChange("recepti")}>{U.segmentRecipes}</button>
    </div>
  );
}
