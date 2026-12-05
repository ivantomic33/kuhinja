// Pure parsing of the public settings RPC result, kept free of server imports so tests can load it.

export type AppPublicSettings = {
  loginEnabled: boolean;
  signupEnabled: boolean;
  emailConfirmationRequired: boolean;
  emailConfirmationResumeAt: string | null;
  maintenance: { enabled: boolean; title: string | null; message: string | null; eta: string | null };
  /** False when the settings RPC is not deployed yet (defaults apply). */
  available: boolean;
};

export const DEFAULT_PUBLIC_SETTINGS: AppPublicSettings = {
  loginEnabled: true,
  signupEnabled: true,
  emailConfirmationRequired: true,
  emailConfirmationResumeAt: null,
  maintenance: { enabled: false, title: null, message: null, eta: null },
  available: false,
};

export function parsePublicSettings(raw: unknown, now = Date.now()): AppPublicSettings {
  if (!raw || typeof raw !== "object") return DEFAULT_PUBLIC_SETTINGS;
  const r = raw as Record<string, unknown>;
  const m = (r.maintenance ?? {}) as Record<string, unknown>;
  const resumeAt = typeof r.email_confirmation_resume_at === "string" ? r.email_confirmation_resume_at : null;
  const resumeMs = resumeAt ? Date.parse(resumeAt) : NaN;
  return {
    loginEnabled: r.login_enabled !== false,
    signupEnabled: r.signup_enabled !== false,
    // Confirmation may only be off while resume_at is a valid time still in the future.
    emailConfirmationRequired: r.email_confirmation_required !== false || !(resumeMs > now),
    emailConfirmationResumeAt: resumeAt,
    maintenance: {
      enabled: m.enabled === true,
      title: typeof m.title === "string" ? m.title : null,
      message: typeof m.message === "string" ? m.message : null,
      eta: typeof m.eta === "string" ? m.eta : null,
    },
    available: true,
  };
}
