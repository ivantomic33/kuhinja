"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getRequestGate } from "@/lib/admin/gate";
import { getPublicSettings } from "@/lib/admin/settings";
import * as sr from "@/lib/i18n/sr";
import { authErrorMessage, zodFieldErrors } from "@/lib/auth/errors";
import { authOrigin } from "@/lib/auth/origin";
import { safeRedirectPath } from "@/lib/auth/safe-redirect";
import { checkoutReturnPath } from "@/lib/billing/checkout-intent";
import { signupMetadataForPilot } from "@/lib/billing/pilot";
import { currentConsent, persistPendingLegalConsent } from "@/lib/legal/consent";
import { recordLoginEvent } from "@/lib/auth/login-events";
import { isFreshRecoverySession } from "@/lib/auth/recovery";
import { registerAutoConfirmed } from "@/lib/auth/register-autoconfirm";
import {
  forgotPasswordSchema,
  googleOAuthInputSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  type ForgotPasswordInput,
  type LoginInput,
  type RegisterInput,
  type ResetPasswordInput,
} from "@/lib/schemas/auth";
import {
  actionError,
  requireActionUser,
  type ActionErrorBody,
} from "@/lib/server/action";
import { clientIp } from "@/lib/security/client-ip";
import {
  AUTH_RATE_LIMITS,
  emailKey,
  hitRateLimit,
  type RateLimitRule,
} from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createAnonClient, createClient } from "@/lib/supabase/server";

export type AuthActionResult = {
  success: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Structured error for callers that need codes (UNAUTHORIZED, etc.). */
  error?: ActionErrorBody;
  url?: string;
  needsEmailConfirmation?: boolean;
  /** Password accepted; the session still needs the second factor (/login/2fa). */
  mfaRequired?: boolean;
};

function mapAuthError(message: string): string {
  return authErrorMessage(message);
}

function logAuthFailure(scope: string, error: { message?: string; status?: number; code?: string } | null) {
  if (!error) return;
  console.error(`[auth:${scope}]`, error.message ?? "unknown", {
    status: error.status,
    code: error.code,
  });
}

type AttemptBlock = "ip" | "email" | null;

/** Per-IP and per-email fixed-window limits shared by the password auth actions (Supabase only sees our server). */
async function checkAuthAttempt(opts: {
  email: string;
  ipRule: RateLimitRule;
  emailRule: RateLimitRule;
}): Promise<AttemptBlock> {
  const ip = clientIp(await headers());
  const [ipOk, emailOk] = await Promise.all([
    hitRateLimit(opts.ipRule, ip),
    hitRateLimit(opts.emailRule, emailKey(opts.email)),
  ]);
  if (!ipOk) return "ip";
  if (!emailOk) return "email";
  return null;
}

function blockedResult(): AuthActionResult {
  const message = sr.auth.errors.rateLimited;
  return { success: false, message, error: { code: "RATE_LIMITED", message } };
}

export async function loginAction(
  input: LoginInput,
): Promise<AuthActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      fieldErrors: zodFieldErrors(parsed.error.issues),
      error: {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid input.",
      },
    };
  }

  const block = await checkAuthAttempt({
    email: parsed.data.email,
    ipRule: AUTH_RATE_LIMITS.loginIp,
    emailRule: AUTH_RATE_LIMITS.loginEmail,
  });
  if (block) return blockedResult();

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    logAuthFailure("login", error);
    const message = mapAuthError(error.message);
    return {
      success: false,
      message,
      error: { code: "UNAUTHORIZED", message },
    };
  }

  if (!data.user || !data.session) {
    logAuthFailure("login", { message: "Password sign-in returned no user or session" });
    return { success: false, message: sr.auth.errors.generic };
  }

  // Admin panel switches (app layer; the Auth hook enforces the same at GoTrue).
  // Admins are never locked out; suspended accounts always are.
  const settings = await getPublicSettings();
  const gate = await getRequestGate(supabase);
  if (gate.suspended || (!settings.loginEnabled && !gate.isAdmin)) {
    await supabase.auth.signOut({ scope: "local" });
    const message = gate.suspended ? sr.auth.errors.accountSuspended : sr.auth.errors.loginDisabled;
    return { success: false, message, error: { code: "FORBIDDEN", message } };
  }

  if (!(await persistPendingLegalConsent(supabase, data.user))) {
    await supabase.auth.signOut({ scope: "local" });
    return { success: false, message: sr.auth.errors.legalConsentFailed };
  }

  await recordLoginEvent(supabase, await headers());
  return { success: true, mfaRequired: Boolean(data.user.factors?.some((f) => f.status === "verified")) };
}

export async function registerAction(
  input: RegisterInput,
  checkout?: string,
  pilot = false,
): Promise<AuthActionResult> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      fieldErrors: zodFieldErrors(parsed.error.issues),
      error: {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid input.",
      },
    };
  }

  // Admin panel: registration closed → no signUp call at all.
  const settings = await getPublicSettings();
  if (!settings.signupEnabled) {
    return {
      success: false,
      message: sr.auth.registerClosed,
      error: { code: "FORBIDDEN", message: sr.auth.registerClosed },
    };
  }

  const block = await checkAuthAttempt({
    email: parsed.data.email,
    ipRule: AUTH_RATE_LIMITS.registerIp,
    emailRule: AUTH_RATE_LIMITS.registerEmail,
  });
  if (block) return blockedResult();

  const origin = authOrigin(await headers());
  const supabase = await createClient();
  const consent = currentConsent(parsed.data.marketingOptIn);
  const checkoutPath = checkoutReturnPath(checkout);
  const pilotMeta = signupMetadataForPilot(pilot);
  const metadata = {
    full_name: parsed.data.fullName,
    venue_name: parsed.data.venueName,
    // Nested object for session-based consent write after verify/login.
    legal_consent: consent,
    // Flat keys kept for older DB triggers / debugging.
    legal_terms_version: consent.terms,
    legal_privacy_version: consent.privacy,
    legal_accepted_at: consent.acceptedAt,
    ...(consent.marketing
      ? { legal_marketing_version: consent.marketing }
      : {}),
    // Request flag only — grant is manual, never automatic.
    ...pilotMeta,
  };

  // Admin switch "Potvrda emaila" temporarily off (max 24 h; getPublicSettings
  // already treats an expired resume_at as "required"). Known risk, shown in
  // the admin panel: an unverified address is marked confirmed, so someone can
  // pre-register a victim's email and a later Google sign-in links into it.
  if (!settings.emailConfirmationRequired) {
    return registerWithoutConfirmation(supabase, parsed.data.email, parsed.data.password, metadata);
  }

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=${checkoutPath ? encodeURIComponent(checkoutPath) : "/login"}`,
      data: metadata,
    },
  });

  if (error) {
    logAuthFailure("register", error);
    const message = mapAuthError(error.message);
    // Never confirm that an address has an account (email enumeration).
    if (message === sr.auth.errors.emailTaken) return registerCheckEmailResult();
    return {
      success: false,
      message,
      error: { code: "VALIDATION_ERROR", message },
    };
  }

  // Supabase returns an obfuscated user with no identities when the email already
  // has an account. Answer exactly like a fresh sign-up so the form cannot be used
  // to probe which addresses are registered (email enumeration).
  const identities = data.user?.identities;
  if (data.user && Array.isArray(identities) && identities.length === 0) {
    return registerCheckEmailResult();
  }

  if (!data.user) {
    logAuthFailure("register", { message: "signUp returned no user and no error" });
    return {
      success: false,
      message: sr.auth.errors.generic,
      error: { code: "INTERNAL_ERROR", message: sr.auth.errors.generic },
    };
  }

  // Profile + default venue are created by the handle_new_user DB trigger
  // from auth metadata (full_name, venue_name).

  if (data.session) {
    const recorded = await persistPendingLegalConsent(supabase, data.user);
    await supabase.auth.signOut({ scope: "local" });
    if (!recorded) {
      return { success: true, needsEmailConfirmation: false, message: sr.auth.errors.legalConsentRetryLogin };
    }
  }

  if (!data.session) return registerCheckEmailResult();
  return { success: true, needsEmailConfirmation: false, message: sr.auth.registerReady };
}

/** The one answer for "new account" and "address already registered" alike. */
function registerCheckEmailResult(): AuthActionResult {
  return { success: true, needsEmailConfirmation: true, message: sr.auth.registerSuccess };
}

/** Same as above while confirmation is off: "account ready, log in". */
function registerReadyResult(message: string = sr.auth.registerReady): AuthActionResult {
  return { success: true, needsEmailConfirmation: false, message };
}

async function registerWithoutConfirmation(
  supabase: Awaited<ReturnType<typeof createClient>>,
  email: string,
  password: string,
  metadata: Record<string, unknown>,
): Promise<AuthActionResult> {
  const outcome = await registerAutoConfirmed({
    // Service role only after the server re-read the switch above. Never reachable from the client.
    createConfirmedUser: async () => {
      const { error } = await createAdminClient().auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: metadata,
      });
      if (error) logAuthFailure("register-autoconfirm", error);
      return error;
    },
    isEmailTaken: (error) => mapAuthError(error.message) === sr.auth.errors.emailTaken,
    signIn: async () => {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      return error ? null : data.user;
    },
    recordConsent: (user) => persistPendingLegalConsent(supabase, user),
    signOut: () => supabase.auth.signOut({ scope: "local" }),
  });
  if (outcome === "ready") return registerReadyResult();
  if (outcome === "consent-retry") return registerReadyResult(sr.auth.errors.legalConsentRetryLogin);
  const message = mapAuthError(outcome.error.message);
  return { success: false, message, error: { code: "VALIDATION_ERROR", message } };
}

export async function forgotPasswordAction(
  input: ForgotPasswordInput,
): Promise<AuthActionResult> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      fieldErrors: zodFieldErrors(parsed.error.issues),
      error: {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid input.",
      },
    };
  }

  const block = await checkAuthAttempt({
    email: parsed.data.email,
    ipRule: AUTH_RATE_LIMITS.forgotIp,
    emailRule: AUTH_RATE_LIMITS.forgotEmail,
  });
  // Per-email limit: answer exactly like a sent email (no mail bombing of one
  // inbox, and nothing that tells whether the address has an account).
  if (block === "email") return { success: true, message: sr.auth.resetEmailSent };
  if (block) return blockedResult();

  const origin = authOrigin(await headers());
  const supabase = await createClient();

  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });

  if (error) {
    logAuthFailure("forgot-password", error);
    const message = mapAuthError(error.message);
    return {
      success: false,
      message,
      error: { code: "INTERNAL_ERROR", message },
    };
  }

  return {
    success: true,
    message: sr.auth.resetEmailSent,
  };
}

export async function resetPasswordAction(
  input: ResetPasswordInput
): Promise<AuthActionResult> {
  // Must be a real user — never trust getSession() alone.
  const auth = await requireActionUser();
  if ("error" in auth) {
    return {
      success: false,
      message: sr.auth.errors.generic,
      error: auth.error,
    };
  }

  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      fieldErrors: zodFieldErrors(parsed.error.issues),
      error: {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid input.",
      },
    };
  }

  // A fresh recovery/OTP link proves email ownership. Any other session (a shared
  // tablet, a stolen cookie) must prove the current password first.
  if (!(await isFreshRecoverySession(auth.supabase))) {
    const current = parsed.data.currentPassword;
    if (!current || !auth.user.email) {
      const message = sr.auth.errors.currentPasswordRequired;
      return {
        success: false,
        message,
        fieldErrors: { currentPassword: message },
        error: { code: "UNAUTHORIZED", message },
      };
    }
    if (!(await hitRateLimit(AUTH_RATE_LIMITS.passwordChangeUser, auth.user.id))) {
      return blockedResult();
    }
    // Throwaway client (no cookies): checks the password without touching this session.
    const check = createAnonClient();
    const { error: reauthError } = await check.auth.signInWithPassword({
      email: auth.user.email,
      password: current,
    });
    if (reauthError) {
      logAuthFailure("reset-password-reauth", reauthError);
      const message = sr.auth.errors.currentPasswordWrong;
      return {
        success: false,
        message,
        fieldErrors: { currentPassword: message },
        error: { code: "UNAUTHORIZED", message },
      };
    }
    // Revoke the session the check just created.
    await check.auth.signOut({ scope: "local" });
  }

  const { error } = await auth.supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    logAuthFailure("reset-password", error);
    const message = mapAuthError(error.message);
    return {
      success: false,
      message,
      error: { code: "INTERNAL_ERROR", message },
    };
  }

  if (!(await persistPendingLegalConsent(auth.supabase, auth.user))) {
    await auth.supabase.auth.signOut({ scope: "local" });
    return { success: true, message: sr.auth.passwordUpdated, url: "/login?consent=retry" };
  }

  return { success: true, message: sr.auth.passwordUpdated };
}

export async function signOutAction() {
  const supabase = await createClient();
  // Prefer getUser so we only clear a verified session cookie set.
  await supabase.auth.getUser();
  // "Odjavljuješ se samo sa ovog uređaja" (Podešavanja §9.12): local scope only.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}

/**
 * "Odjavi sa svih" (Podešavanja · Moj nalog): revokes every refresh token of
 * the user (`scope: "global"`), then sends them to /login. The client clears
 * offline caches (clearClientUserState) before calling this.
 */
export async function signOutEverywhereAction(): Promise<AuthActionResult> {
  const auth = await requireActionUser();
  if ("error" in auth) {
    return { success: false, message: sr.auth.errors.generic, error: auth.error };
  }
  const { error } = await auth.supabase.auth.signOut({ scope: "global" });
  if (error) {
    logAuthFailure("sign-out-everywhere", error);
    const message = mapAuthError(error.message);
    return { success: false, message, error: { code: "INTERNAL_ERROR", message } };
  }
  redirect("/login");
}

export async function getGoogleOAuthUrl(
  nextPath = "/dashboard"
): Promise<AuthActionResult> {
  const parsed = googleOAuthInputSchema.safeParse({ nextPath });
  if (!parsed.success) {
    return {
      success: false,
      message: sr.auth.errors.oauthFailed,
      error: actionError("VALIDATION_ERROR", "Invalid redirect path.").error,
    };
  }

  // Sign-in switch off: Google start is refused, except on the admin login
  // path (admins are never locked out; the callback re-checks the role).
  // New accounts are refused by auth_hook_before_user_created while it is off.
  const safeNext = safeRedirectPath(parsed.data.nextPath);
  const settings = await getPublicSettings();
  if (!settings.loginEnabled && !safeNext.startsWith("/admin")) {
    return {
      success: false,
      message: sr.auth.errors.loginDisabled,
      error: actionError("FORBIDDEN", sr.auth.errors.loginDisabled).error,
    };
  }

  const origin = authOrigin(await headers());
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(safeRedirectPath(parsed.data.nextPath))}`,
      skipBrowserRedirect: true,
    },
  });

  if (error || !data.url) {
    logAuthFailure("google-oauth", error);
    return {
      success: false,
      message: sr.auth.errors.oauthFailed,
      error: actionError("INTERNAL_ERROR", sr.auth.errors.oauthFailed).error,
    };
  }

  return { success: true, url: data.url };
}
