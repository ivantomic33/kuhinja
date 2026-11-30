"use client";

import { useState, type FormEvent } from "react";
import { primaryCtaClass } from "./landing-links";

const contactFields = [
  { name: "name", label: "Ime", type: "text", autoComplete: "name", maxLength: 80, required: true },
  { name: "restaurant", label: "Naziv restorana", type: "text", autoComplete: "organization", maxLength: 120, required: true },
  { name: "email", label: "Email", type: "email", autoComplete: "email", maxLength: 254, required: true },
  { name: "phone", label: "Telefon (opciono)", type: "tel", autoComplete: "tel", maxLength: 40, required: false },
] as const;

const fieldClass = "focus-ring min-h-11 w-full rounded-lg border border-border-strong bg-background px-3 py-2 text-base text-text";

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
    <div id="demo" tabIndex={-1} className="mt-6 grid scroll-mt-24 gap-4 rounded-2xl border border-border bg-surface p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-8">
      <div>
        <h3 id="demo-title" className="text-ui-xl">Zakaži demo</h3>
        <p className="mt-2 text-sm text-text-2">
          {email
            ? "Pripremi zahtev i pošalji ga iz svoje aplikacije za e-poštu."
            : "Zakazivanje će biti dostupno kada se doda kontakt email."}
        </p>
      </div>
      <form
        aria-labelledby="demo-title"
        action={email ? `mailto:${email}` : undefined}
        method="post"
        encType="text/plain"
        onSubmit={openDraft}
        onInput={() => setStatus("")}
        className="w-full max-w-2xl"
      >
        <fieldset disabled={!email} className="grid min-w-0 gap-4 sm:grid-cols-2">
          {contactFields.map(({ name, label, type, autoComplete, maxLength, required }) => (
            <label key={name} className="grid min-w-0 gap-1.5 text-sm font-medium">
              {label}
              <input
                name={name}
                type={type}
                autoComplete={autoComplete}
                maxLength={maxLength}
                required={required}
                pattern={type === "text" ? ".*\\S.*" : undefined}
                className={fieldClass}
              />
            </label>
          ))}
          <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
            Poruka
            <textarea
              name="message"
              required
              rows={3}
              maxLength={1000}
              className={fieldClass}
              onInput={(event) => {
                const input = event.currentTarget;
                input.setCustomValidity(input.value && !input.value.trim() ? "Unesi poruku." : "");
              }}
            />
          </label>
          <button type="submit" className={`${primaryCtaClass} sm:justify-self-start disabled:cursor-not-allowed disabled:border disabled:border-border-strong disabled:bg-surface-3 disabled:text-text-2`}>
            Pripremi e-poruku
          </button>
        </fieldset>
        <p role="status" className={status ? "mt-2 text-sm text-text-2" : undefined}>{status}</p>
      </form>
    </div>
  );
}
