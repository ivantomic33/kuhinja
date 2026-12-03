"use server";

import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CONFIRM_WORDS, CONFIRMATION_HOURS, confirmWordMatches } from "@/lib/admin/confirm-words";
import { adminRpcError } from "@/lib/admin/errors";
import { requestMeta, requireAdminAction, type AdminSession } from "@/lib/admin/guard";
import { ADMIN_INVITE_PATH, isAdminInviteToken } from "@/lib/admin/invite";
import { MANUAL_DURATIONS, manualEndsAt } from "@/lib/admin/manual-plan";
import { authOrigin } from "@/lib/auth/origin";
import { sendMarketingCampaign, sendMarketingEmail } from "@/lib/email/marketing";
import { sr } from "@/lib/i18n/sr";
import {
  actionData,
  actionError,
  isActionError,
  parseActionInput,
  type ActionResult,
} from "@/lib/server/action";
import { createAdminClient } from "@/lib/supabase/admin";
import { createAnonClient, createClient } from "@/lib/supabase/server";

/**
 * Admin server actions. Every action:
 * 1. re-checks role + aal2 (+ fresh TOTP for dangerous ones) on the server;
 * 2. validates input with a strict schema (never trusts a hidden role field);
 * 3. calls a SECURITY DEFINER RPC that checks the same again in SQL and writes
 *    the append-only audit row with the reason, IP and user agent.
 * The service-role client is used only after those checks, and only for Auth
 * admin calls that SQL cannot do (bans on suspension).
 */

const reason = z.string().trim().min(3, "Razlog je obavezan.").max(500);
const uuid = z.string().uuid();

async function rpc<T>(session: AdminSession, fn: string, args: Record<string, unknown>): Promise<ActionResult<T>> {
  const meta = await requestMeta();
  const { data, error } = await session.supabase.rpc(fn, { ...args, p_ip: meta.ip, p_user_agent: meta.userAgent });
  if (error) {
    const mapped = adminRpcError(error);
    if (mapped.code === "INTERNAL_ERROR") console.error(`[admin:${fn}]`, error.code, error.message);
    return actionError(mapped.code, mapped.message);
  }
  return actionData(data as T);
}

function revalidateAdmin() {
  revalidatePath("/admin", "layout");
}

// ---------------------------------------------------------------- Pristup
const accessSchema = z
  .object({
    key: z.enum(["login", "signup", "confirmation"]),
    enabled: z.boolean(),
    reason,
    hours: z.number().int().optional().nullable(),
    confirmWord: z.string().optional().nullable(),
  })
  .strict();

export async function setAccessAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const parsed = parseActionInput(accessSchema, input);
  if ("error" in parsed) return parsed;
  const { key, enabled, hours, confirmWord } = parsed.data;
  // Email confirmation can no longer be switched off: registering without a
  // verified address enabled pre-account takeover (see docs/security/audit-2026-12.md).
  // Turning it back ON stays allowed so an older "temporarily off" row can be closed.
  if (key === "confirmation" && !enabled) {
    return actionError("FORBIDDEN", sr.admin.pristup.confirmationLocked);
  }
  // Turning a switch into the dangerous state needs step-up + the type-in word.
  const dangerous = !enabled;
  const session = await requireAdminAction("owner", { stepUp: dangerous });
  if (isActionError(session)) return session;
  if (dangerous && !confirmWordMatches(key, confirmWord)) {
    return actionError("VALIDATION_ERROR", `Da potvrdiš, ukucaj ${CONFIRM_WORDS[key]}`);
  }
  if (key === "confirmation" && !enabled && !CONFIRMATION_HOURS.includes((hours ?? 0) as 1 | 6 | 24)) {
    return actionError("VALIDATION_ERROR", "Trajanje može biti 1 h, 6 h ili 24 h.");
  }
  const result = await rpc<unknown>(session, "admin_set_access", {
    p_key: key,
    p_enabled: enabled,
    p_reason: parsed.data.reason,
    p_hours: key === "confirmation" && !enabled ? hours : null,
  });
  if (isActionError(result)) return result;
  revalidateAdmin();
  return actionData({ ok: true });
}

// ---------------------------------------------------------------- Održavanje
const maintenanceSchema = z
  .object({ enabled: z.boolean(), reason, confirmWord: z.string().optional().nullable() })
  .strict();

export async function setMaintenanceAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const parsed = parseActionInput(maintenanceSchema, input);
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("owner", { stepUp: parsed.data.enabled });
  if (isActionError(session)) return session;
  if (parsed.data.enabled && !confirmWordMatches("maintenance", parsed.data.confirmWord)) {
    return actionError("VALIDATION_ERROR", `Da potvrdiš, ukucaj ${CONFIRM_WORDS.maintenance}`);
  }
  const result = await rpc<unknown>(session, "admin_set_maintenance", {
    p_enabled: parsed.data.enabled,
    p_reason: parsed.data.reason,
  });
  if (isActionError(result)) return result;
  revalidateAdmin();
  return actionData({ ok: true });
}

const maintenanceMessageSchema = z
  .object({
    title: z.string().trim().min(1, "Naslov je obavezan.").max(80),
    message: z.string().trim().min(1, "Poruka je obavezna.").max(240, "Najviše 240 znakova."),
    eta: z.string().datetime().nullable(),
    autoOffAt: z.string().datetime().nullable(),
    reason,
  })
  .strict();

export async function saveMaintenanceMessageAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const parsed = parseActionInput(maintenanceMessageSchema, input);
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("owner");
  if (isActionError(session)) return session;
  const result = await rpc<unknown>(session, "admin_save_maintenance_message", {
    p_title: parsed.data.title,
    p_message: parsed.data.message,
    p_eta: parsed.data.eta,
    p_auto_off_at: parsed.data.autoOffAt,
    p_reason: parsed.data.reason,
  });
  if (isActionError(result)) return result;
  revalidateAdmin();
  return actionData({ ok: true });
}

// ---------------------------------------------------------------- Obaveštenja
const bannerSchema = z
  .object({
    id: uuid.nullable(),
    body: z.string().trim().min(1, "Tekst je obavezan.").max(160, "Najviše 160 znakova."),
    kind: z.enum(["info", "novo", "upozorenje"]),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    plans: z.array(z.enum(["free", "pro", "business"])).min(1, "Izaberi bar jedan paket."),
    link: z
      .string()
      .trim()
      .max(200)
      .regex(/^(\/[A-Za-z0-9/_.~%?=&-]*)?$/, "Link mora biti putanja u aplikaciji, npr. /uvoz.")
      .refine((v) => !v.startsWith("//"), "Link mora biti putanja u aplikaciji, npr. /uvoz.")
      .nullable(),
    schedule: z.boolean(),
    reason,
  })
  .strict();

export async function saveBannerAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = parseActionInput(bannerSchema, input);
  if ("error" in parsed) return parsed;
  if (Date.parse(parsed.data.endsAt) <= Date.parse(parsed.data.startsAt)) {
    return actionError("VALIDATION_ERROR", "„Do“ mora biti posle „Prikazuj od“.");
  }
  const session = await requireAdminAction("owner");
  if (isActionError(session)) return session;
  const result = await rpc<string>(session, "admin_save_banner", {
    p_id: parsed.data.id,
    p_body: parsed.data.body,
    p_kind: parsed.data.kind,
    p_starts_at: parsed.data.startsAt,
    p_ends_at: parsed.data.endsAt,
    p_plans: parsed.data.plans,
    p_link: parsed.data.link || null,
    p_schedule: parsed.data.schedule,
    p_reason: parsed.data.reason,
  });
  if (isActionError(result)) return result;
  revalidateAdmin();
  return actionData({ id: result.data });
}

export async function endBannerAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const parsed = parseActionInput(z.object({ id: uuid, reason }).strict(), input);
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("owner");
  if (isActionError(session)) return session;
  const result = await rpc<unknown>(session, "admin_end_banner", { p_id: parsed.data.id, p_reason: parsed.data.reason });
  if (isActionError(result)) return result;
  revalidateAdmin();
  return actionData({ ok: true });
}

// ---------------------------------------------------------------- Email kampanje
const campaignSchema = z
  .object({
    subject: z.string().trim().min(3, "Naslov je obavezan.").max(150),
    text: z.string().trim().min(10, "Tekst je prekratak.").max(10_000),
    reason,
    test: z.boolean(),
  })
  .strict();

/** Test goes only to the admin; the real send needs fresh 2FA and goes to every consenting user. */
export async function sendCampaignAction(input: unknown): Promise<ActionResult<{ sent: number; failed: number }>> {
  const parsed = parseActionInput(campaignSchema, input);
  if ("error" in parsed) return parsed;
  const { subject, text, reason: why, test } = parsed.data;
  const session = await requireAdminAction("owner", { stepUp: !test });
  if (isActionError(session)) return session;
  if (test && !session.email) return actionError("VALIDATION_ERROR", sr.admin.kampanje.noEmail);
  let result: { sent: number; failed: number };
  try {
    result = test
      ? (await sendMarketingEmail({ userId: session.userId, email: session.email! }, { subject, text }))
        ? { sent: 1, failed: 0 }
        : { sent: 0, failed: 1 }
      : await sendMarketingCampaign({ subject, text });
  } catch (error) {
    console.error("[admin:campaign]", error instanceof Error ? error.message : "UNKNOWN_ERROR");
    return actionError("INTERNAL_ERROR", sr.admin.kampanje.sendFailed);
  }
  const logged = await rpc<number>(session, "admin_log_campaign", {
    p_subject: subject,
    p_recipients: result.sent,
    p_test: test,
    p_reason: why,
  });
  if (isActionError(logged)) console.error("[admin:campaign] audit log failed after send");
  return actionData(result);
}

// ---------------------------------------------------------------- Korisnici
export async function addNoteAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const parsed = parseActionInput(
    z.object({ userId: uuid, body: z.string().trim().min(1, "Beleška je prazna.").max(2000) }).strict(),
    input,
  );
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("support");
  if (isActionError(session)) return session;
  const result = await rpc<unknown>(session, "admin_add_note", { p_user_id: parsed.data.userId, p_body: parsed.data.body });
  if (isActionError(result)) return result;
  revalidatePath("/admin/korisnici");
  return actionData({ ok: true });
}

const grantSchema = z
  .object({
    userId: uuid,
    plan: z.enum(["free", "pro", "business"]),
    duration: z.enum(MANUAL_DURATIONS),
    date: z.string().datetime().nullable(),
    reason,
  })
  .strict();

/** Free = revoke the manual grant now (§18 Q9 default). Step-up: §18 Q7 default. */
export async function grantManualAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const parsed = parseActionInput(grantSchema, input);
  if ("error" in parsed) return parsed;
  const endsAt = parsed.data.plan === "free" ? null : manualEndsAt(parsed.data.duration, parsed.data.date);
  if (endsAt === "invalid") return actionError("VALIDATION_ERROR", "Izaberi datum u budućnosti.");
  const session = await requireAdminAction("support", { stepUp: true });
  if (isActionError(session)) return session;
  const result = await rpc<unknown>(session, "admin_grant_manual", {
    p_user_id: parsed.data.userId,
    p_plan: parsed.data.plan,
    p_ends_at: endsAt,
    p_reason: parsed.data.reason,
  });
  if (isActionError(result)) return result;
  revalidateAdmin();
  return actionData({ ok: true });
}

async function banUsers(ids: string[], ban: boolean): Promise<number> {
  if (ids.length === 0) return 0;
  let failed = 0;
  try {
    const admin = createAdminClient();
    // Small batches; a workspace has at most a few dozen members (plan caps).
    for (const id of ids) {
      const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: ban ? "876000h" : "none" });
      if (error) {
        failed += 1;
        console.error("[admin:ban]", error.status, error.message);
      }
    }
  } catch (error) {
    console.error("[admin:ban]", error instanceof Error ? error.message : "unknown");
    return ids.length;
  }
  return failed;
}

export async function suspendAccountAction(input: unknown): Promise<ActionResult<{ members: number; banFailures: number }>> {
  const parsed = parseActionInput(
    z.object({ userId: uuid, reason, confirmWord: z.string() }).strict(),
    input,
  );
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("support", { stepUp: true });
  if (isActionError(session)) return session;
  if (!confirmWordMatches("suspend", parsed.data.confirmWord)) {
    return actionError("VALIDATION_ERROR", `Da potvrdiš, ukucaj ${CONFIRM_WORDS.suspend}`);
  }
  const result = await rpc<string[]>(session, "admin_suspend_account", {
    p_user_id: parsed.data.userId,
    p_reason: parsed.data.reason,
  });
  if (isActionError(result)) return result;
  const members = Array.isArray(result.data) ? result.data : [];
  // Ends refresh tokens and blocks new sign-in at GoTrue level as well.
  const banFailures = await banUsers(members, true);
  revalidateAdmin();
  return actionData({ members: members.length, banFailures });
}

/** Unsuspend (§18 Q11 default: owner + support, reason + audit, no type-in word). */
export async function liftSuspensionAction(input: unknown): Promise<ActionResult<{ members: number }>> {
  const parsed = parseActionInput(z.object({ userId: uuid, reason }).strict(), input);
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("support");
  if (isActionError(session)) return session;
  const result = await rpc<string[]>(session, "admin_lift_suspension", {
    p_user_id: parsed.data.userId,
    p_reason: parsed.data.reason,
  });
  if (isActionError(result)) return result;
  const members = Array.isArray(result.data) ? result.data : [];
  await banUsers(members, false);
  revalidateAdmin();
  return actionData({ members: members.length });
}

async function accountEmail(session: AdminSession, userId: string) {
  const { data, error } = await session.supabase.rpc("admin_account_detail", { p_user_id: userId });
  if (error || !data) return null;
  const detail = data as { email?: string | null; email_confirmed_at?: string | null };
  return detail.email ? { email: detail.email, confirmed: Boolean(detail.email_confirmed_at) } : null;
}

/** Sends the normal Supabase recovery email (no new mail provider). */
export async function sendPasswordResetAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const parsed = parseActionInput(z.object({ userId: uuid, reason }).strict(), input);
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("support");
  if (isActionError(session)) return session;
  const account = await accountEmail(session, parsed.data.userId);
  if (!account) return actionError("NOT_FOUND", "Nalog nije pronađen.");
  const origin = authOrigin(await headers());
  const { error } = await createAnonClient().auth.resetPasswordForEmail(account.email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });
  if (error) {
    console.error("[admin:reset]", error.status, error.message);
    return actionError("INTERNAL_ERROR", "Slanje nije uspelo. Pokušaj ponovo.");
  }
  const logged = await rpc<unknown>(session, "admin_log_action", {
    p_action: "user.password_reset",
    p_target_user: parsed.data.userId,
    p_reason: parsed.data.reason,
  });
  if (isActionError(logged)) return logged;
  revalidatePath("/admin/korisnici");
  return actionData({ ok: true });
}

export async function resendConfirmationAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const parsed = parseActionInput(z.object({ userId: uuid, reason }).strict(), input);
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("support");
  if (isActionError(session)) return session;
  const account = await accountEmail(session, parsed.data.userId);
  if (!account) return actionError("NOT_FOUND", "Nalog nije pronađen.");
  if (account.confirmed) return actionError("VALIDATION_ERROR", "Email je već potvrđen");
  const origin = authOrigin(await headers());
  const { error } = await createAnonClient().auth.resend({
    type: "signup",
    email: account.email,
    options: { emailRedirectTo: `${origin}/auth/callback?next=/login` },
  });
  if (error) {
    console.error("[admin:resend]", error.status, error.message);
    return actionError("INTERNAL_ERROR", "Slanje nije uspelo. Pokušaj ponovo.");
  }
  const logged = await rpc<unknown>(session, "admin_log_action", {
    p_action: "user.resend_confirmation",
    p_target_user: parsed.data.userId,
    p_reason: parsed.data.reason,
  });
  if (isActionError(logged)) return logged;
  revalidatePath("/admin/korisnici");
  return actionData({ ok: true });
}

// ---------------------------------------------------------------- Admini
function hashToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Owner invites support/reader (§18 Q20 default). Link is shown once; no mailer. */
export async function createInviteAction(input: unknown): Promise<ActionResult<{ link: string }>> {
  const parsed = parseActionInput(
    z.object({ email: z.string().trim().toLowerCase().email("Unesi ispravan email."), role: z.enum(["support", "reader"]), reason }).strict(),
    input,
  );
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("owner", { stepUp: true });
  if (isActionError(session)) return session;
  const token = randomBytes(32).toString("base64url");
  const result = await rpc<string>(session, "admin_create_invite", {
    p_email: parsed.data.email,
    p_role: parsed.data.role,
    p_token_hash: hashToken(token),
    p_reason: parsed.data.reason,
  });
  if (isActionError(result)) return result;
  revalidatePath("/admin/admini");
  const origin = authOrigin(await headers());
  return actionData({ link: `${origin}${ADMIN_INVITE_PATH}?t=${token}` });
}

export async function revokeInviteAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const parsed = parseActionInput(z.object({ id: uuid, reason }).strict(), input);
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("owner");
  if (isActionError(session)) return session;
  const result = await rpc<unknown>(session, "admin_revoke_invite", { p_id: parsed.data.id, p_reason: parsed.data.reason });
  if (isActionError(result)) return result;
  revalidatePath("/admin/admini");
  return actionData({ ok: true });
}

export async function setAdminRoleAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const parsed = parseActionInput(
    z.object({ userId: uuid, role: z.enum(["owner", "support", "reader"]), reason }).strict(),
    input,
  );
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("owner", { stepUp: true });
  if (isActionError(session)) return session;
  if (parsed.data.userId === session.userId) return actionError("FORBIDDEN", "Sebi ne možeš da menjaš ulogu");
  const result = await rpc<unknown>(session, "admin_set_role", {
    p_user_id: parsed.data.userId,
    p_role: parsed.data.role,
    p_reason: parsed.data.reason,
  });
  if (isActionError(result)) return result;
  revalidateAdmin();
  return actionData({ ok: true });
}

export async function removeAdminAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const parsed = parseActionInput(z.object({ userId: uuid, reason }).strict(), input);
  if ("error" in parsed) return parsed;
  const session = await requireAdminAction("owner", { stepUp: true });
  if (isActionError(session)) return session;
  if (parsed.data.userId === session.userId) return actionError("FORBIDDEN", "Sebi ne možeš da menjaš ulogu");
  const result = await rpc<unknown>(session, "admin_remove", { p_user_id: parsed.data.userId, p_reason: parsed.data.reason });
  if (isActionError(result)) return result;
  revalidateAdmin();
  return actionData({ ok: true });
}

/**
 * Accept an admin invite for the signed-in user (email must match, checked in
 * SQL). Does not need an existing admin role; 2FA enrollment follows.
 */
export async function acceptInviteAction(input: unknown): Promise<ActionResult<{ role: string }>> {
  const parsed = parseActionInput(z.object({ token: z.string().refine(isAdminInviteToken) }).strict(), input);
  if ("error" in parsed) return actionError("NOT_FOUND", "Poziv nije važeći ili je istekao.");
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return actionError("UNAUTHORIZED", "Prijavi se ponovo.");
  const { data, error } = await supabase.rpc("admin_accept_invite", { p_token_hash: hashToken(parsed.data.token) });
  if (error) {
    const mapped = adminRpcError(error);
    return actionError(mapped.code, mapped.message);
  }
  return actionData({ role: String(data) });
}
