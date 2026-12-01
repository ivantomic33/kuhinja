"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { SaveBar } from "@/components/settings/SaveBar";
import { useToast } from "@/components/ui/Toast";
import { updateProfileAction } from "@/lib/auth/profile-actions";
import { settingsPagesSr } from "@/lib/i18n/settings-pages";
import { cn } from "@/lib/utils/cn";

const copy = settingsPagesSr.nalog;

export type SettingsAccountFormProps = {
  initialName: string;
  email: string;
};

/** Card "Profil" (Moj nalog): Ime i prezime (editable) + Email read-only. Valuta moved to Restoran. */
export function SettingsAccountForm({ initialName, email }: SettingsAccountFormProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [saved, setSaved] = useState(initialName);
  const [name, setName] = useState(initialName);
  const dirty = name.trim() !== saved;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [nameError, setNameError] = useState<string | undefined>();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!dirty) return;
    setError(undefined);
    setNameError(undefined);
    setLoading(true);

    try {
      const result = await updateProfileAction({ full_name: name.trim() });

      if ("error" in result) {
        if (result.error.code === "VALIDATION_ERROR") {
          setNameError(result.error.message);
          return;
        }
        setError(
          result.error.code === "UNAUTHORIZED" ? copy.signedOutError : copy.saveError
        );
        return;
      }

      setName(result.data.full_name);
      setSaved(result.data.full_name);
      toast(settingsPagesSr.saveBar.saved, "success");
      router.refresh();
    } catch {
      setError(copy.saveError);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form id="st-profile-form" onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
      <div>
        <label className="field-label" htmlFor="settings-name">
          {copy.name}
        </label>
        <div className="field-input">
          <input
            id="settings-name"
            name="fullName"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setNameError(undefined);
            }}
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? "settings-name-error" : undefined}
            autoComplete="name"
            placeholder={copy.namePlaceholder}
          />
        </div>
        {nameError ? (
          <p id="settings-name-error" role="alert" className="mt-1 text-ui-sm text-danger">
            {nameError}
          </p>
        ) : null}
      </div>

      <div>
        <label className="field-label" htmlFor="settings-email">
          {copy.email}
        </label>
        <div className={cn("field-input opacity-90")}>
          <input
            id="settings-email"
            name="email"
            type="email"
            value={email}
            readOnly
            aria-readonly="true"
            aria-describedby="settings-email-hint"
          />
        </div>
        <p id="settings-email-hint" className="mt-1 text-ui-xs text-text-3">{copy.emailHint}</p>
      </div>

      {error ? (
        <p role="alert" className="text-ui-sm text-danger">
          {error}
        </p>
      ) : null}

      <SaveBar dirty={dirty} loading={loading} formId="st-profile-form" onDiscard={() => { setName(saved); setNameError(undefined); }} />
    </form>
  );
}
