"use client";

import {
  useCallback,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import { FileSpreadsheet, Upload, X } from "lucide-react";
import { posImportSr as t } from "@/lib/i18n/pos-import";
import { cn } from "@/lib/utils/cn";

export type PosImportDropzoneProps = {
  file: File | null;
  disabled?: boolean;
  busy?: boolean;
  error?: string | null;
  onFile: (file: File | null) => void;
  /** Summary under the file name once it is parsed ("11 artikala · …"). */
  fileMeta?: string | null;
  className?: string;
};

// Include .xls so choosing it is possible; step 1 then shows errorXls.
const ACCEPT =
  ".csv,.xls,.xlsx,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export function PosImportDropzone({
  file,
  disabled = false,
  busy = false,
  error = null,
  onFile,
  fileMeta = null,
  className,
}: PosImportDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const [dragging, setDragging] = useState(false);

  const openPicker = useCallback(() => {
    if (disabled || busy) return;
    inputRef.current?.click();
  }, [busy, disabled]);

  const handleFiles = useCallback(
    (list: FileList | null) => {
      const next = list?.[0] ?? null;
      onFile(next);
    },
    [onFile],
  );

  const onInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    handleFiles(event.target.files);
    // Allow re-selecting the same file name.
    event.target.value = "";
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    if (disabled || busy) return;
    handleFiles(event.dataTransfer.files);
  };

  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (disabled || busy) return;
    setDragging(true);
  };

  const onDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (event.currentTarget.contains(event.relatedTarget as Node)) return;
    setDragging(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openPicker();
    }
  };

  return (
    <div className={cn("grid gap-3", className)}>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled || busy || undefined}
        aria-describedby={error ? `${inputId}-error` : `${inputId}-hint`}
        aria-label={t.dropTitle}
        onClick={openPicker}
        onKeyDown={onKeyDown}
        onDrop={onDrop}
        onDragOver={onDragOver}
        onDragEnter={onDragOver}
        onDragLeave={onDragLeave}
        className={cn(
          "flex min-h-[120px] cursor-pointer flex-col items-center justify-center gap-2 rounded-[12px] border border-dashed px-4 py-6 text-center transition-colors",
          "focus-ring bg-surface-2/40",
          dragging
            ? "border-accent bg-accent/5"
            : "border-border-strong hover:border-accent/60",
          (disabled || busy) && "pointer-events-none opacity-60",
        )}
      >
        <span className="flex size-10 items-center justify-center rounded-[10px] bg-surface-3 text-text">
          <Upload className="size-5" aria-hidden="true" />
        </span>
        <p className="text-ui-md font-semibold text-text">{t.dropTitle}</p>
        <p id={`${inputId}-hint`} className="text-ui-sm text-text-2">
          {t.dropHint}{" "}
          <button
            type="button"
            className="text-text-2 underline-offset-2 hover:text-text hover:underline"
            onClick={(event) => {
              event.stopPropagation();
              openPicker();
            }}
            disabled={disabled || busy}
          >
            {t.dropBrowse}
          </button>
          {" · "}{t.dropTypes}
          <span className="sr-only"> {t.dropKeyboard}</span>
        </p>
      </div>

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        disabled={disabled || busy}
        onChange={onInputChange}
      />

      {file ? (
        <div className="flex items-center gap-3 rounded-[12px] border border-success/40 bg-success/10 py-2.5 pl-3.5 pr-2">
          <FileSpreadsheet className="size-5 shrink-0 text-success" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-ui-sm font-semibold text-text">{file.name}</span>
            {fileMeta ? <span className="block truncate text-ui-xs text-text-2">{fileMeta}</span> : null}
          </span>
          <button
            type="button"
            className="inline-flex size-11 items-center justify-center rounded-[10px] text-text-2 hover:bg-surface-3 hover:text-text focus-ring"
            aria-label={t.removeFile}
            disabled={busy}
            onClick={() => onFile(null)}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {busy ? (
        <p className="text-ui-sm text-text-2" role="status">
          {t.parsing}
        </p>
      ) : null}

      {error ? (
        <p id={`${inputId}-error`} className="text-ui-sm text-danger-text" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
