"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthDivider } from "@/components/auth/AuthDivider";
import { AuthError } from "@/components/auth/AuthError";
import { AuthField } from "@/components/auth/AuthField";
import { CaptchaField, captchaRequired } from "@/components/auth/CaptchaField";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { loginAction } from "@/lib/auth/actions";
import { safeRedirectPath } from "@/lib/auth/safe-redirect";
import { checkoutReturnPath } from "@/lib/billing/checkout-intent";
import { loginSchema } from "@/lib/schemas/auth";
import { sr } from "@/lib/i18n/sr";

export function LoginForm({ googleEnabled, next, consent, callback, blocked }: {
  googleEnabled: boolean;
  next?: string;
  consent?: string;
  callback?: string;
  /** Set by /auth/callback when an admin-panel switch blocked the sign-in. */
  blocked?: string;
}) {
  const router = useRouter();
  const nextPath = safeRedirectPath(next);
  const checkout = checkoutReturnPath(nextPath);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | undefined>(
    consent === "retry" ? sr.auth.errors.legalConsentRetryLogin
      : callback === "retry" ? sr.auth.errors.callbackRetryLogin
        : blocked === "suspended" ? sr.auth.errors.accountSuspended
          : blocked === "login" ? sr.auth.errors.loginDisabled
            : undefined,
  );
  const [loading, setLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setFormError(undefined);

    const parsed = loginSchema.safeParse({ email, password });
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
      const result = await loginAction(parsed.data, captchaToken);
      // Tokens are single-use: get a fresh one for the next attempt.
      setCaptchaReset((n) => n + 1);

      if (!result.success) {
        setFieldErrors(result.fieldErrors ?? {});
        setFormError(result.message);
        setLoading(false);
        return;
      }

      router.replace(nextPath);
      router.refresh();
    } catch (error) {
      console.error("[login-form]", error);
      setFormError(sr.auth.errors.generic);
      setCaptchaReset((n) => n + 1);
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <form method="post" action="/login" onSubmit={onSubmit} className="flex flex-col gap-2" noValidate>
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
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          required
        />

        <div className="-mt-1 flex justify-end">
          <Link
            href="/forgot-password"
            className="focus-ring rounded-sm text-sm font-medium text-text-2 underline-offset-4 hover:text-accent hover:underline"
          >
            {sr.auth.forgotPasswordLink}
          </Link>
        </div>

        <CaptchaField action="login" onToken={setCaptchaToken} resetSignal={captchaReset} />

        <AuthError message={formError} />

        <PrimaryButton type="submit" size="lg" fullWidth loading={loading}>
          {formError ? sr.common.retry : sr.auth.signIn}
        </PrimaryButton>
      </form>

      {googleEnabled ? (
        <>
          <AuthDivider />
          <GoogleButton nextPath={nextPath} />
        </>
      ) : null}

      <p className="pt-2 text-center text-sm text-text-2">
        {sr.auth.noAccount}{" "}
        <Link
          href={checkout ? `/register?next=${encodeURIComponent(checkout)}` : "/register"}
          className="focus-ring rounded-sm font-semibold text-accent underline-offset-4 hover:underline"
        >
          {sr.auth.signUp}
        </Link>
      </p>
    </div>
  );
}
