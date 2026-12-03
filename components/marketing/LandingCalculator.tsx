"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Calculator } from "lucide-react";
import { z } from "zod";
import { primaryCtaClass, textLinkClass } from "./landing-links";
import { SectionEyebrow, sectionTitleClass } from "./SectionEyebrow";
import { useCountUp } from "./useCountUp";

const draftKey = "treuplate.demo-recipe";
const empty = { dish: "", ingredient: "", price: "", quantity: "" };
const draftSchema = z.object({
  dish: z.string().max(100),
  ingredient: z.string().max(100),
  price: z.string().max(18),
  quantity: z.string().max(18),
});
type Draft = z.infer<typeof draftSchema>;
const money = new Intl.NumberFormat("sr-Latn-RS", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const field = "focus-ring min-h-11 w-full rounded-lg border border-border-strong bg-background px-3 py-2 text-base text-text";

function positive(value: string) {
  const trimmed = value.trim();
  if (!/^\d+(?:[.,]\d+)?$/.test(trimmed)) return null;
  const number = Number(trimmed.replace(",", "."));
  return Number.isFinite(number) && number > 0 ? number : null;
}

function estimate(draft: Draft) {
  const price = positive(draft.price);
  const quantity = positive(draft.quantity);
  return price !== null && quantity !== null ? price * (quantity / 1000) : null;
}

function readDraft(): Draft | null {
  try {
    return draftSchema.safeParse(JSON.parse(sessionStorage.getItem(draftKey) ?? "null")).data ?? null;
  } catch {
    return null;
  }
}

export function LandingCalculator() {
  const [draft, setDraft] = useState(empty);
  const [error, setError] = useState("");
  useEffect(() => {
    const saved = readDraft();
    if (saved) setDraft(saved);
  }, []);
  const cost = estimate(draft);
  // The visible figure counts up; screen readers get only the final value.
  const shownCost = useCountUp(cost);
  const receiptRows = [
    ["Sastojak", draft.ingredient.trim()],
    ["Nabavna cena", positive(draft.price) === null ? "" : `${draft.price.trim()} din/kg`],
    ["Količina", positive(draft.quantity) === null ? "" : `${draft.quantity.trim()} g`],
  ] as const;

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.dish.trim() || !draft.ingredient.trim() || cost === null) {
      setError("Unesi naziv jela, sastojak, cenu i količinu veću od nule.");
      return;
    }
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(draft));
    } catch {
      setError("Pregledač ne može da sačuva nacrt. Proveri podešavanja skladištenja.");
      return;
    }
    window.location.assign("/register?kalkulator=1");
  }

  function input(key: keyof Draft, label: string, placeholder: string, decimal = false) {
    return (
      <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
        {label}
        <input className={`${field} placeholder:text-text-3`} required maxLength={decimal ? 18 : 100} inputMode={decimal ? "decimal" : undefined}
          placeholder={placeholder} autoComplete="off"
          value={draft[key]} onChange={(event) => {
            setError("");
            setDraft({ ...draft, [key]: event.target.value });
          }} />
      </label>
    );
  }

  return (
    <section id="kalkulator" aria-labelledby="mini-calculator-title" className="scroll-mt-24">
      <SectionEyebrow icon={Calculator}>Probaj odmah</SectionEyebrow>
      <h2 id="mini-calculator-title" className={`${sectionTitleClass} mt-4`}>Izračunaj trošak porcije</h2>
      <p className="mb-5 mt-2 max-w-xl text-sm text-text-2">Probaj na jednom sastojku. Bez naloga, rezultat se računa dok kucaš.</p>
      <form onSubmit={save} className="fx-beam grid overflow-hidden rounded-xl border border-border bg-surface shadow-[0_40px_100px_-50px_color-mix(in_srgb,var(--accent)_45%,transparent)] lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 content-start gap-4 p-5 sm:p-8">
          <div className="grid gap-4 sm:grid-cols-2">
            {input("dish", "Naziv jela", "npr. Pileća supa")}
            {input("ingredient", "Sastojak", "npr. Pileće meso")}
            {input("price", "Nabavna cena (din/kg)", "npr. 650", true)}
            {input("quantity", "Količina po porciji (g)", "npr. 120", true)}
          </div>
          {error ? <p role="alert" className="text-sm text-danger-text">{error}</p> : null}
        </div>
        <div className="flex min-w-0 flex-col gap-5 border-t border-dashed border-border-strong bg-surface-2 p-5 sm:p-8 lg:border-l lg:border-t-0">
          <div className="landing-ticket rounded-t-lg border border-b-0 border-border-strong bg-background px-4 pb-6 pt-4">
            <p className="flex items-center justify-between gap-3 text-xs font-semibold uppercase tracking-[0.12em] text-text-3">
              <span>Obračun</span>
              <span>1 porcija</span>
            </p>
            <p className="mt-2 truncate font-semibold text-text">{draft.dish.trim() || "Tvoje jelo"}</p>
            <dl className="landing-rule mt-3 grid gap-1.5 pt-3 text-sm">
              {receiptRows.map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-3">
                  <dt className="shrink-0 text-text-2">{label}</dt>
                  <dd className="min-w-0 truncate text-right font-medium tabular-nums text-text">{value || "—"}</dd>
                </div>
              ))}
            </dl>
            <div className="landing-rule mt-3 pt-3">
              <p className="text-sm text-text-2">Trošak sastojka po porciji</p>
              <p className={`mt-1 break-words text-ui-3xl font-semibold tracking-tight tabular-nums ${cost === null ? "text-text-3" : "text-accent"}`}>
                <span aria-hidden="true">{cost === null || shownCost === null ? "—" : `${money.format(shownCost)} din`}</span>
                <span aria-live="polite" className="sr-only">{cost === null ? "" : `${money.format(cost)} din`}</span>
              </p>
            </div>
          </div>
          <p className="text-sm text-text-2">{cost === null ? "Unesi cenu i količinu da vidiš iznos." : "U aplikaciji sabiraš sve sastojke recepta."}</p>
          <button type="submit" className={`${primaryCtaClass} sm:self-start lg:self-stretch`}>Sačuvaj i nastavi</button>
        </div>
      </form>
    </section>
  );
}

export function CalculatorDraftPreview() {
  const [draft, setDraft] = useState<Draft | null>(null);
  useEffect(() => { setDraft(readDraft()); }, []);
  if (!draft) return null;
  const cost = estimate(draft);
  return (
    <aside aria-label="Nacrt iz kalkulatora" className="mb-4 rounded-lg border border-border bg-surface-2 p-4 text-sm">
      <p className="break-words font-semibold">{draft.dish}</p>
      <p className="break-words text-text-2">{draft.ingredient} · {draft.quantity} g · {draft.price} din/kg</p>
      {cost !== null ? <p className="mt-1 font-semibold">{money.format(cost)} din po porciji</p> : null}
      <p className="mt-1 text-text-2">Nacrt je sačuvan u ovom tabu.</p>
      <Link href="/#kalkulator" className={textLinkClass}>Izmeni obračun</Link>
    </aside>
  );
}
