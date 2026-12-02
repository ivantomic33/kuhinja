"use client";

import Link from "next/link";
import { MailCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AuthDivider } from "@/components/auth/AuthDivider";
import { AuthError } from "@/components/auth/AuthError";
import { AuthField } from "@/components/auth/AuthField";
import { CaptchaField, captchaRequired } from "@/components/auth/CaptchaField";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { LegalConsentFields } from "@/components/auth/LegalConsentFields";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { registerAction } from "@/lib/auth/actions";
import { registerSchema } from "@/lib/schemas/auth";
import { sr } from "@/lib/i18n/sr";

export function RegisterForm({ checkout, pilot = false, googleEnabled }: {
  checkout?: string;
  pilot?: boolean;
  googleEnabled: boolean;
}) {
  const loginHref = checkout ? `/login?next=${encodeURIComponent(checkout)}` : "/login";
  const [fullName, setFullName] = useState("");
  const [venueName, setVenueName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | undefined>();
  const [successMessage, setSuccessMessage] = useState<string | undefined>();
  const [needsEmailConfirmation, setNeedsEmailConfirmation] = useState(true);
  const [loading, setLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setFormError(undefined);
    setSuccessMessage(undefined);

    const parsed = registerSchema.safeParse({
      fullName,
      venueName,
      email,
      password,
      acceptTerms,
      marketingOptIn,
    });

    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !errors[key]) {
          errors[key] = issue.message;
        }
      }
      setFieldErrors(errors);
      return;
    }

    if (captchaRequired && !captchaToken) {
      setFormError(sr.auth.errors.captchaRequired);
      return;
    }

    setFieldErrors({});
    setLoading(true);

    try {
      const result = await registerAction(parsed.data, checkout, pilot, captchaToken);
      // Tokens are single-use: get a fresh one for the next attempt.
      setCaptchaReset((n) => n + 1);

      if (!result.success) {
        setFieldErrors(result.fieldErrors ?? {});
        // Only show a form-level message when the server sent one.
        // Field-only validation errors should not also show the generic banner.
        setFormError(result.message);
        return;
      }

      setNeedsEmailConfirmation(result.needsEmailConfirmation ?? true);
      setSuccessMessage(result.message ?? sr.auth.registerSuccess);
      setPassword("");
    } catch (error) {
      console.error("[register-form]", error);
      setFormError(sr.auth.errors.generic);
      setCaptchaReset((n) => n + 1);
    } finally {
      setLoading(false);
    }
  }

  if (successMessage) {
    return (
      <div className="flex flex-col gap-4">
        <div
          role="status"
          className="flex items-start gap-3 rounded-[var(--radius-input)] border border-accent/30 bg-accent/10 p-4"
        >
          <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent/15 text-accent">
            <MailCheck className="size-5" />
          </span>
          <div>
            <p className="text-base font-semibold text-text">
              {needsEmailConfirmation ? sr.auth.checkEmailTitle : sr.auth.registeredTitle}
            </p>
            <p className="mt-1 text-sm text-text-2">{successMessage}</p>
          </div>
        </div>
        <Link
          href={loginHref}
          className="focus-ring rounded-sm text-center text-sm font-semibold text-accent underline-offset-4 hover:underline"
        >
          {sr.auth.backToLogin}
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <form
        method="post"
        action="/register"
        onSubmit={onSubmit}
        className="flex flex-col gap-2"
        noValidate
      >
        <AuthField
          label={sr.auth.fullName}
          name="fullName"
          type="text"
          autoComplete="name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          error={fieldErrors.fullName}
          required
        />
        <AuthField
          label={sr.auth.venueName}
          name="venueName"
          type="text"
          autoComplete="organization"
          value={venueName}
          onChange={(e) => setVenueName(e.target.value)}
          error={fieldErrors.venueName}
          required
        />
        <AuthField
          label={sr.auth.email}
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
          required
        />
        <AuthField
          label={sr.auth.password}
          name="password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          required
        />

        <LegalConsentFields
          acceptTerms={acceptTerms}
          marketingOptIn={marketingOptIn}
          onAcceptTerms={setAcceptTerms}
          onMarketingOptIn={setMarketingOptIn}
          error={fieldErrors.acceptTerms}
        />
        <CaptchaField action="register" onToken={setCaptchaToken} resetSignal={captchaReset} />

        <AuthError message={formError} />

        <PrimaryButton type="submit" size="lg" fullWidth loading={loading}>
          {formError ? sr.common.retry : sr.auth.signUp}
        </PrimaryButton>
      </form>

      {googleEnabled ? (
        <>
          <AuthDivider />
          <div className="space-y-2">
            <GoogleButton nextPath={checkout ?? "/dashboard"} />
            <p className="text-center text-xs leading-relaxed text-text-3">{sr.auth.googleConsentHint}</p>
          </div>
        </>
      ) : null}

      <p className="pt-2 text-center text-sm text-text-2">
        {sr.auth.hasAccount}{" "}
        <Link
          href={loginHref}
          className="focus-ring rounded-sm font-semibold text-accent underline-offset-4 hover:underline"
        >
          {sr.auth.signIn}
        </Link>
      </p>
    </div>
  );
}
