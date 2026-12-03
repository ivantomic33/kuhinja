import "server-only";
import type { User } from "@supabase/supabase-js";
import { LEGAL_VERSIONS, REQUIRED_CONSENT_DOCUMENTS } from "@/lib/legal/versions";
import { pendingLegalConsentSchema, type PendingLegalConsent } from "@/lib/schemas/legal";
import type { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";

type Supabase = Awaited<ReturnType<typeof createClient>>;
type ConsentRow = Database["public"]["Tables"]["legal_consents"]["Insert"];
type ConsentWriter = {
  from(table: "legal_consents"): {
    upsert(
      rows: ConsentRow[],
      options: { onConflict: string; ignoreDuplicates: boolean },
    ): PromiseLike<{ error: { code: string; message?: string } | null }>;
  };
};

export function currentConsent(marketingOptIn: boolean): PendingLegalConsent {
  return {
    terms: LEGAL_VERSIONS.terms.version,
    privacy: LEGAL_VERSIONS.privacy.version,
    acceptedAt: new Date().toISOString(),
    ...(marketingOptIn ? { marketing: LEGAL_VERSIONS.marketing.version } : {}),
  };
}

export async function insertLegalConsent(
  supabase: ConsentWriter,
  userId: string,
  consent: PendingLegalConsent,
) {
  const documents = consent.marketing
    ? [...REQUIRED_CONSENT_DOCUMENTS, "marketing" as const]
    : REQUIRED_CONSENT_DOCUMENTS;
  // Pending consent comes from user-editable metadata: record only the versions this
  // build actually shows. A stale or forged version is dropped, so the consent gate
  // asks again. accepted_at is set by the database (trigger), never by the client.
  const rows = documents
    .filter((document) => consent[document] === LEGAL_VERSIONS[document].version)
    .map((document) => ({ user_id: userId, document, version: consent[document]! }));
  if (rows.length === 0) return null;
  const { error } = await supabase.from("legal_consents").upsert(rows, {
    onConflict: "user_id,document,version",
    ignoreDuplicates: true,
  });
  return error;
}

export async function persistPendingLegalConsent(supabase: Supabase, user: User) {
  const pending: unknown = user.user_metadata.legal_consent;
  if (pending == null) return true;

  const parsed = pendingLegalConsentSchema.safeParse(pending);
  if (!parsed.success) {
    // Field paths + zod codes only, never the metadata values.
    const fields = parsed.error.issues.map((issue) => `${issue.path.join(".") || "(root)"}:${issue.code}`);
    console.error("Could not store registration consent", "INVALID_PENDING_CONSENT", fields.join(","));
    return false;
  }

  let error = await insertLegalConsent(supabase, user.id, parsed.data);
  if (error?.code === "42501") {
    // Retry only for the Auth-verified session and its saved acceptance metadata.
    const { data, error: authError } = await supabase.auth.getUser();
    if (authError || data.user?.id !== user.id) {
      console.error("Could not retry registration consent on the server", "AUTH_RECHECK_FAILED");
    } else {
      const verified = pendingLegalConsentSchema.safeParse(data.user.user_metadata.legal_consent);
      if (!verified.success) {
        console.error("Could not retry registration consent on the server", "INVALID_PENDING_CONSENT");
      } else {
        try {
          error = await insertLegalConsent(createAdminClient(), data.user.id, verified.data);
        } catch (retryError) {
          // e.g. "Missing Supabase admin environment variables." — never a key value.
          console.error(
            "Could not retry registration consent on the server",
            retryError instanceof Error ? retryError.message : "UNKNOWN_ERROR",
          );
        }
      }
    }
  }
  if (error) {
    // Code + PostgREST message only (no row details), so the cause is visible in logs.
    console.error("Could not store registration consent", error.code, error.message ?? "");
    return false;
  }

  // A failed metadata cleanup can be retried without changing the stored rows.
  await supabase.auth.updateUser({ data: { legal_consent: null } });
  return true;
}

export type RequiredConsentStatus = {
  /** Every required document is accepted at its current LEGAL_VERSIONS version. */
  current: boolean;
  /** Some required document was accepted at an older version (re-acceptance, not first acceptance). */
  previous: boolean;
};

/** Compares the user's stored consent rows with the current required document versions. */
export async function requiredConsentStatus(supabase: Supabase, userId: string): Promise<RequiredConsentStatus> {
  const { data, error } = await supabase
    .from("legal_consents")
    .select("document, version")
    .eq("user_id", userId)
    .in("document", [...REQUIRED_CONSENT_DOCUMENTS]);
  if (error) throw new Error("Could not check required legal consents.");
  const rows = data ?? [];
  const current = REQUIRED_CONSENT_DOCUMENTS.every((document) =>
    rows.some((row) => row.document === document && row.version === LEGAL_VERSIONS[document].version),
  );
  return { current, previous: !current && rows.length > 0 };
}

/** True when the user has an active (not withdrawn) marketing consent for the current version. */
export async function hasMarketingConsent(supabase: Supabase, userId: string) {
  const { data, error } = await supabase
    .from("legal_consents")
    .select("id")
    .eq("user_id", userId)
    .eq("document", "marketing")
    .eq("version", LEGAL_VERSIONS.marketing.version)
    .is("withdrawn_at", null)
    .limit(1);
  if (error) throw new Error("Could not check marketing consent.");
  return (data ?? []).length > 0;
}

/** True when every required document is accepted at its current version (bumping a version re-prompts everyone). */
export async function hasRequiredConsents(supabase: Supabase, userId: string) {
  return (await requiredConsentStatus(supabase, userId)).current;
}
