"use server";

import { z } from "zod";
import { LEGAL_VERSIONS } from "@/lib/legal/versions";
import { registerLegalConsentSchema, type RegisterLegalConsentInput } from "@/lib/schemas/legal";
import { actionData, actionError, internalError, parseActionInput, requireActionUser } from "@/lib/server/action";
import { currentConsent, hasRequiredConsents, insertLegalConsent } from "@/lib/legal/consent";
import * as sr from "@/lib/i18n/sr";

export async function recordLegalConsent(input: RegisterLegalConsentInput) {
  const parsed = parseActionInput(registerLegalConsentSchema, input);
  if ("error" in parsed) return parsed;

  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  // Any signed-in user may record the current versions (first Google acceptance or re-acceptance).
  if (await hasRequiredConsents(auth.supabase, auth.user.id)) return actionData(null);

  const error = await insertLegalConsent(
    auth.supabase,
    auth.user.id,
    currentConsent(parsed.data.marketingOptIn),
  );
  return error
    ? actionError("INTERNAL_ERROR", sr.auth.errors.legalConsentFailed)
    : actionData(null);
}

const marketingConsentSchema = z.object({ optIn: z.boolean() }).strict();

/** Gives or withdraws the optional marketing email consent (settings → Moj nalog). */
export async function setMarketingConsent(input: { optIn: boolean }) {
  const parsed = parseActionInput(marketingConsentSchema, input);
  if ("error" in parsed) return parsed;

  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const { error } = await auth.supabase.rpc("set_marketing_consent", {
    p_version: LEGAL_VERSIONS.marketing.version,
    p_opt_in: parsed.data.optIn,
  });
  return error ? internalError("set-marketing-consent", error) : actionData({ optIn: parsed.data.optIn });
}
