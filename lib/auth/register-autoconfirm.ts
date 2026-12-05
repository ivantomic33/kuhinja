// Signup while the admin "email confirmation" switch is off. Clients are injected so
// tests/register-autoconfirm.test.mjs can drive it without Supabase or Next.js.

type AuthError = { message: string };

export type AutoConfirmSteps<U> = {
  /** Service-role createUser with email_confirm: true. */
  createConfirmedUser: () => Promise<AuthError | null>;
  isEmailTaken: (error: AuthError) => boolean;
  signIn: () => Promise<U | null>;
  recordConsent: (user: U) => Promise<boolean>;
  signOut: () => Promise<unknown>;
};

export type AutoConfirmOutcome = "ready" | "consent-retry" | { error: AuthError };

export async function registerAutoConfirmed<U>(steps: AutoConfirmSteps<U>): Promise<AutoConfirmOutcome> {
  const createError = await steps.createConfirmedUser();
  if (createError) {
    // Never confirm that an address has an account (email enumeration).
    return steps.isEmailTaken(createError) ? "ready" : { error: createError };
  }
  // Short-lived session only to write legal consent; the user logs in themselves next.
  const user = await steps.signIn();
  if (!user) return "ready";
  try {
    return (await steps.recordConsent(user)) ? "ready" : "consent-retry";
  } finally {
    await steps.signOut();
  }
}
