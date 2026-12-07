"use client";

import { useId, useState, type FormEvent } from "react";
import { RotateCcw } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { defaultShiftTimes, formatHours, resolveShiftTimes, shiftLength, templateCodes } from "@/lib/schedule/math";
import type { ShiftTime, ShiftTimes, TemplateCode } from "@/lib/schedule/types";
import { cn } from "@/lib/utils/cn";
import { useShiftCatalog } from "./shift-catalog";

type TemplateTimes = Record<TemplateCode, ShiftTime>;

/** 00:00, 00:30 … 23:30 — same 30-minute grid the database accepts. */
const timeOptions = Array.from({ length: 48 }, (_, slot) =>
  `${String(Math.floor(slot / 2)).padStart(2, "0")}:${slot % 2 ? "30" : "00"}`);

function sameTimes(a: TemplateTimes, b: TemplateTimes) {
  return templateCodes.every((code) => a[code].start === b[code].start && a[code].end === b[code].end);
}

/** Owner edits the location's Jutro / Popodne / Noć / Dupla times. */
export function ShiftTemplatesSheet({ times, editable, setup = false, onSave, onClose }: {
  times?: ShiftTimes | null;
  editable: boolean;
  /** First run: nothing saved yet, so the suggested times can be confirmed as they are. */
  setup?: boolean;
  onSave: (times: TemplateTimes) => Promise<void>;
  onClose: () => void;
}) {
  const shifts = useShiftCatalog();
  const [saved] = useState(() => resolveShiftTimes(times));
  const [draft, setDraft] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fieldId = useId();
  const invalid = templateCodes.filter((code) => draft[code].start === draft[code].end);
  const changed = setup || !sameTimes(draft, saved);
  const isDefault = sameTimes(draft, defaultShiftTimes);

  function update(code: TemplateCode, field: keyof ShiftTime, value: string) {
    setError("");
    setDraft((current) => ({ ...current, [code]: { ...current[code], [field]: value } }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || invalid.length || !changed) return;
    setError(""); setSaving(true);
    try {
      await onSave(draft);
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Promena nije sačuvana. Pokušaj ponovo.");
    } finally {
      setSaving(false);
    }
  }

  return <BottomSheet open title={setup ? "Radno vreme smena" : "Šabloni smena"}
    description={setup ? "Pre prvog rasporeda upiši kada kod tebe počinje i završava se svaka smena. Ponuđena vremena su samo predlog." : editable ? "Podesi kada počinje i završava se svaka smena. Sati, trošak i upozorenja se odmah preračunavaju." : "Vremena smena za ovaj lokal."}
    onClose={() => { if (!saving) onClose(); }}>
    <form className="r-form" aria-describedby={error ? `${fieldId}-error` : undefined} onSubmit={(event) => void submit(event)}>
      <div className="rp-tpl-list">
        {templateCodes.map((code) => {
          const shift = shifts[code];
          const { start, end } = draft[code];
          const same = start === end;
          const overnight = !same && end < start;
          const labelId = `${fieldId}-${code}`;
          const hintId = `${labelId}-hint`;
          return <div key={code} className={cn("rp-tpl", same && "rp-tpl-bad")} role="group" aria-labelledby={labelId} aria-describedby={hintId}>
            <div className="rp-tpl-head">
              <span id={labelId} className="rp-tpl-name"><i className={cn("r-sw", shift.className)} aria-hidden="true" />{shift.name}</span>
              <small id={hintId} className="rp-tpl-len">
                {same ? "Početak i kraj ne mogu biti isti" : `${formatHours(shiftLength(start, end))} h${overnight ? " · do sutra" : ""}`}
              </small>
            </div>
            <label htmlFor={`${labelId}-start`}>Od
              <select id={`${labelId}-start`} className="field-control" value={start} disabled={!editable || saving}
                aria-invalid={same || undefined} onChange={(event) => update(code, "start", event.target.value)}>
                {timeOptions.map((time) => <option key={time} value={time}>{time}</option>)}
              </select>
            </label>
            <label htmlFor={`${labelId}-end`}>Do
              <select id={`${labelId}-end`} className="field-control" value={end} disabled={!editable || saving}
                aria-invalid={same || undefined} onChange={(event) => update(code, "end", event.target.value)}>
                {timeOptions.map((time) => <option key={time} value={time}>{time}</option>)}
              </select>
            </label>
          </div>;
        })}
      </div>
      {editable ? <p className="rp-tpl-note">Važi za sve nedelje ovog lokala, i za već upisane smene. Prilagođene smene ostaju kako su upisane.</p> : null}
      {error ? <p id={`${fieldId}-error`} role="alert" className="text-sm text-danger">{error}</p> : null}
      {editable ? <div className="r-form-actions rp-tpl-actions">
        <PrimaryButton variant="ghost" className="rp-tpl-reset" leftIcon={<RotateCcw aria-hidden="true" />} disabled={saving || isDefault}
          onClick={() => { setError(""); setDraft(defaultShiftTimes); }}>Podrazumevano</PrimaryButton>
        <PrimaryButton variant="ghost" disabled={saving} onClick={onClose}>Otkaži</PrimaryButton>
        <PrimaryButton type="submit" loading={saving} disabled={!changed || invalid.length > 0}>{setup ? "Sačuvaj i nastavi" : "Sačuvaj"}</PrimaryButton>
      </div> : <div className="r-form-actions"><PrimaryButton variant="ghost" onClick={onClose}>Zatvori</PrimaryButton></div>}
    </form>
  </BottomSheet>;
}
