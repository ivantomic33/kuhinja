"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { CalendarClock, Check, Clock, Info, Mail, MonitorPlay } from "lucide-react";
import { sr } from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";
import { primaryCtaClass, secondaryCtaClass } from "./landing-links";

const contactFields = [
  { name: "name", label: "Ime", type: "text", autoComplete: "name", maxLength: 80, required: true, placeholder: "Marko Marković" },
  { name: "restaurant", label: "Naziv restorana", type: "text", autoComplete: "organization", maxLength: 120, required: true, placeholder: "Bistro Kod Marka" },
  { name: "email", label: "Email", type: "email", autoComplete: "email", maxLength: 254, required: true, placeholder: "ime@restoran.rs" },
  { name: "phone", label: "Telefon", type: "tel", autoComplete: "tel", maxLength: 40, required: false, placeholder: "+381 6x xxx xxxx" },
] as const;

const demoIncludes = [
  "Recept, normativ i trošak porcije na tvojim namirnicama",
  "Trebovanje, zalihe i upozorenja o food cost-u",
  "Raspored smena i pristup zaposlenih",
  "Preporuka paketa prema veličini tvoje ekipe",
] as const;

const fieldClass = cn(
  "focus-ring min-h-11 w-full rounded-lg border border-border-strong bg-background px-3 py-2 text-base text-text",
  "placeholder:text-text-3 hover:border-text-3 focus-visible:border-accent",
  "user-invalid:border-danger disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-border-strong",
);

const smallCta = "min-h-11 px-4 py-2";

function FieldLabel({ label, required }: { label: string; required: boolean }) {
  return (
    <span className="flex items-baseline justify-between gap-2 text-sm font-medium text-text">
      {label}
      {required ? null : <span className="text-xs font-normal text-text-2">opciono</span>}
    </span>
  );
}

export function LandingContact({ email }: { email?: string }) {
  const [status, setStatus] = useState("");

  function openDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email) return;

    const form = event.currentTarget;
    const entries = new FormData(form);
    const lines = contactFields.map(({ name, label }) => `${label}: ${String(entries.get(name) ?? "").trim()}`);
    const message = String(entries.get("message") ?? "").trim();
    const subject = encodeURIComponent("Zahtev za TreuPlate demo");
    const body = encodeURIComponent([...lines, "", message].join("\r\n"));

    setStatus("Zahtev je spreman. Pošalji ga iz svoje aplikacije za e-poštu.");
    window.location.href = `mailto:${email}?subject=${subject}&body=${body}`;
  }

  return (
    <div
      id="demo"
      tabIndex={-1}
      className="mt-8 grid scroll-mt-24 overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--shadow)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
    >
      <div className="flex flex-col gap-6 border-b border-border bg-[linear-gradient(160deg,var(--accent-soft),transparent_55%)] p-5 sm:p-8 lg:border-r lg:border-b-0">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-accent">
            <MonitorPlay className="size-3.5" aria-hidden="true" />
            Demo uživo
          </p>
          <h3 id="demo-title" className="mt-2 text-ui-2xl font-semibold tracking-tight text-text">
            Zakaži demo
          </h3>
          <p className="mt-2 max-w-md text-sm text-text-2">
            Pokazujemo TreuPlate na primeru tvoje kuhinje i odgovaramo na pitanja o paketima i uvođenju u rad.
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-border bg-background/40 p-3">
            <dt className="flex items-center gap-1.5 text-xs text-text-2">
              <Clock className="size-3.5" aria-hidden="true" />
              Trajanje
            </dt>
            <dd className="mt-1 text-sm font-semibold text-text">Oko 30 minuta</dd>
          </div>
          <div className="rounded-xl border border-border bg-background/40 p-3">
            <dt className="flex items-center gap-1.5 text-xs text-text-2">
              <CalendarClock className="size-3.5" aria-hidden="true" />
              Format
            </dt>
            <dd className="mt-1 text-sm font-semibold text-text">Video poziv</dd>
          </div>
        </dl>

        <div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-text-2">Šta prolazimo</p>
          <ul className="flex flex-col gap-2.5 text-sm text-text">
            {demoIncludes.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft-strong)] text-accent">
                  <Check className="size-3" aria-hidden="true" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="mt-auto text-xs text-text-2">Bez obaveze i bez kartice. Free plan možeš da otvoriš odmah.</p>
      </div>

      <form
        aria-labelledby="demo-title"
        aria-describedby={email ? undefined : "demo-unavailable"}
        action={email ? `mailto:${email}` : undefined}
        method="post"
        encType="text/plain"
        onSubmit={openDraft}
        onInput={() => setStatus("")}
        className="flex flex-col gap-5 p-5 sm:p-8"
      >
        {email ? null : (
          <div
            id="demo-unavailable"
            className="flex gap-3 rounded-xl border border-[var(--accent-line)] bg-[var(--accent-soft-faint)] p-4"
          >
            <Info className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-text">Zakazivanje stiže uskoro</p>
              <p className="mt-1 text-sm text-text-2">
                Formular će se otključati kada dodamo kontakt email. Do tada možeš da počneš besplatno ili prijaviš lokal za pilot.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href="/register" prefetch={false} className={cn(primaryCtaClass, smallCta)}>
                  Započni besplatno
                </Link>
                <Link href="/register?pilot=1" prefetch={false} className={cn(secondaryCtaClass, smallCta)}>
                  {sr.marketing.landing.pilotCta}
                </Link>
              </div>
            </div>
          </div>
        )}

        <fieldset disabled={!email} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <legend className="sr-only">Podaci za demo</legend>
          {contactFields.map(({ name, label, type, autoComplete, maxLength, required, placeholder }) => (
            <label key={name} className="grid min-w-0 gap-1.5">
              <FieldLabel label={label} required={required} />
              <input
                name={name}
                type={type}
                autoComplete={autoComplete}
                maxLength={maxLength}
                required={required}
                placeholder={placeholder}
                pattern={type === "text" ? ".*\\S.*" : undefined}
                className={fieldClass}
              />
            </label>
          ))}
          <label className="grid gap-1.5 sm:col-span-2">
            <FieldLabel label="Poruka" required />
            <textarea
              name="message"
              required
              rows={4}
              maxLength={1000}
              placeholder="Npr. broj lokala, veličina ekipe i šta želiš da vidiš."
              className={cn(fieldClass, "resize-y")}
              onInput={(event) => {
                const input = event.currentTarget;
                input.setCustomValidity(input.value && !input.value.trim() ? "Unesi poruku." : "");
              }}
            />
          </label>
          <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="inline-flex items-center gap-1.5 text-xs text-text-2">
              <Mail className="size-3.5 shrink-0" aria-hidden="true" />
              Otvara se tvoja aplikacija za e-poštu sa pripremljenom porukom.
            </p>
            <button
              type="submit"
              className={cn(
                primaryCtaClass,
                "shrink-0 disabled:cursor-not-allowed disabled:border disabled:border-border-strong disabled:bg-surface-3 disabled:text-text-2",
              )}
            >
              Pripremi e-poruku
            </button>
          </div>
        </fieldset>
        <p role="status" className={status ? "text-sm text-text-2" : "sr-only"}>{status}</p>
      </form>
    </div>
  );
}
