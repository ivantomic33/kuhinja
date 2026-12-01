"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getRequestGate } from "@/lib/admin/gate";
import { getPublicSettings } from "@/lib/admin/settings";
import { sr } from "@/lib/i18n/sr";
import { authErrorMessage, zodFieldErrors } from "@/lib/auth/errors";
import { authOrigin } from "@/lib/auth/origin";
import { safeRedirectPath } from "@/lib/auth/safe-redirect";
import { checkoutReturnPath } from "@/lib/billing/checkout-intent";
import { signupMetadataForPilot } from "@/lib/billing/pilot";
import { currentConsent, persistPendingLegalConsent } from "@/lib/legal/consent";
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
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type AuthActionResult = {
  success: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Structured error for callers that need codes (UNAUTHORIZED, etc.). */
  error?: ActionErrorBody;
  url?: string;
  needsEmailConfirmation?: boolean;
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

export async function loginAction(
  input: LoginInput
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

  return { success: true };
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

  // Email confirmation temporarily off (admin switch, max 24 h, resume_at in
  // the future): create the user pre-confirmed on the server, then sign in.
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
    return {
      success: false,
      message,
      error: { code: "VALIDATION_ERROR", message },
    };
  }

  // Supabase may return a user with empty identities when the email already
  // exists (email enumeration protection). Treat that as "email taken".
  const identities = data.user?.identities;
  if (data.user && Array.isArray(identities) && identities.length === 0) {
    return {
      success: false,
      message: sr.auth.errors.emailTaken,
      error: { code: "VALIDATION_ERROR", message: sr.auth.errors.emailTaken },
    };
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

  return {
    success: true,
    needsEmailConfirmation: !data.session,
    message: data.session ? sr.auth.registerReady : sr.auth.registerSuccess,
  };
}

async function registerWithoutConfirmation(
  supabase: Awaited<ReturnType<typeof createClient>>,
  email: string,
  password: string,
  metadata: Record<string, unknown>,
): Promise<AuthActionResult> {
  // Service role only after the server confirmed the switch is off and still
  // inside its window. Never reachable from the client.
  const { error: createError } = await createAdminClient().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: metadata,
  });
  if (createError) {
    logAuthFailure("register-autoconfirm", createError);
    const message = mapAuthError(createError.message);
    return { success: false, message, error: { code: "VALIDATION_ERROR", message } };
  }
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    return { success: true, needsEmailConfirmation: false, message: sr.auth.registerReady };
  }
  const recorded = await persistPendingLegalConsent(supabase, data.user);
  await supabase.auth.signOut({ scope: "local" });
  return {
    success: true,
    needsEmailConfirmation: false,
    message: recorded ? sr.auth.registerReady : sr.auth.errors.legalConsentRetryLogin,
  };
}

export async function forgotPasswordAction(
  input: ForgotPasswordInput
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
  // Recovery session must be a real user — never trust getSession() alone.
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
