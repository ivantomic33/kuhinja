import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSeoSiteUrl } from "@/lib/seo/site";
import {
  isNegative,
  locationOptions,
  normalizeReview,
  reviewsToAlert,
  shouldFetchNextPage,
  type GoogleApiReview,
  type LocationOption,
  type NormalizedReview,
} from "@/lib/reviews/google";
import { decryptToken, encryptToken } from "@/lib/reviews/token-crypto";

/**
 * Google Business Profile: OAuth tokeni, lokacije, recenzije, odgovori.
 * Sve ide preko service role klijenta — pozivaoci moraju prethodno proveriti ulogu.
 */

const TIMEOUT = 15_000;

export class GoogleApiError extends Error {
  constructor(message: string, readonly status: number, readonly revoked = false) {
    super(message);
  }
}

/** Nove tabele još nisu u database.types — netipizovan klijent za njih. */
export function reviewsAdmin(): SupabaseClient {
  return createAdminClient() as unknown as SupabaseClient;
}

export function googleOAuthConfig(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret || !process.env.GOOGLE_TOKEN_KEY?.trim()) return null;
  return { clientId, clientSecret };
}

export const sealToken = (token: string, workspaceId: string) =>
  encryptToken(token, process.env.GOOGLE_TOKEN_KEY, workspaceId);
export const openToken = (payload: string, workspaceId: string) =>
  decryptToken(payload, process.env.GOOGLE_TOKEN_KEY, workspaceId);

async function tokenRequest(body: Record<string, string>): Promise<{ access_token: string; refresh_token?: string; id_token?: string }> {
  const config = googleOAuthConfig();
  if (!config) throw new GoogleApiError("Google OAuth not configured", 500);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...body, client_id: config.clientId, client_secret: config.clientSecret }),
    signal: AbortSignal.timeout(TIMEOUT),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; error?: string };
  if (!res.ok || !json.access_token) {
    // invalid_grant = korisnik opozvao pristup ili token istekao.
    throw new GoogleApiError(`token ${json.error ?? res.status}`, res.status, json.error === "invalid_grant");
  }
  return json as { access_token: string; refresh_token?: string };
}

export function exchangeCode(code: string, redirectUri: string) {
  return tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri });
}

export async function accessTokenFor(refreshToken: string): Promise<string> {
  return (await tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken })).access_token;
}

export async function revokeToken(token: string): Promise<void> {
  await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    signal: AbortSignal.timeout(TIMEOUT),
  }).catch(() => undefined);
}

async function googleGet<T>(url: string, accessToken: string): Promise<T> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(TIMEOUT),
    cache: "no-store",
  });
  if (!res.ok) throw new GoogleApiError(`GET ${new URL(url).pathname} ${res.status}`, res.status, res.status === 401);
  return (await res.json()) as T;
}

export async function googleEmail(accessToken: string): Promise<string | null> {
  try {
    const info = await googleGet<{ email?: string }>("https://openidconnect.googleapis.com/v1/userinfo", accessToken);
    return typeof info.email === "string" ? info.email.slice(0, 320) : null;
  } catch {
    return null;
  }
}

/** Sve lokacije na svim nalozima korisnika (najviše 50 — mali restorani imaju 1–3). */
export async function listLocations(accessToken: string): Promise<LocationOption[]> {
  const accounts = await googleGet<{ accounts?: { name?: string }[] }>(
    "https://mybusinessaccountmanagement.googleapis.com/v1/accounts?pageSize=20",
    accessToken,
  );
  const out: LocationOption[] = [];
  for (const account of accounts.accounts ?? []) {
    if (!account.name || !/^accounts\/\d+$/.test(account.name)) continue;
    const page = await googleGet<{ locations?: Parameters<typeof locationOptions>[1] }>(
      `https://mybusinessbusinessinformation.googleapis.com/v1/${account.name}/locations?pageSize=100&readMask=name,title,storefrontAddress`,
      accessToken,
    );
    out.push(...locationOptions(account.name, page.locations ?? []));
    if (out.length >= 50) break;
  }
  return out.slice(0, 50);
}

async function fetchReviewPages(locationName: string, accessToken: string, lastSyncAt: string | null): Promise<NormalizedReview[]> {
  const out: NormalizedReview[] = [];
  let pageToken: string | undefined;
  for (let pagesRead = 0; ; ) {
    const params = new URLSearchParams({ pageSize: "50", orderBy: "updateTime desc" });
    if (pageToken) params.set("pageToken", pageToken);
    const page = await googleGet<{ reviews?: GoogleApiReview[]; nextPageToken?: string }>(
      `https://mybusiness.googleapis.com/v4/${locationName}/reviews?${params.toString()}`,
      accessToken,
    );
    const reviews = (page.reviews ?? []).map(normalizeReview).filter((r): r is NormalizedReview => r !== null);
    out.push(...reviews);
    pagesRead += 1;
    pageToken = page.nextPageToken;
    if (!pageToken || !shouldFetchNextPage(reviews, lastSyncAt, pagesRead)) break;
  }
  return out;
}

export async function putReply(locationName: string, googleReviewId: string, comment: string, accessToken: string): Promise<void> {
  const url = `https://mybusiness.googleapis.com/v4/${locationName}/reviews/${encodeURIComponent(googleReviewId)}/reply`;
  const res = await fetch(url, {
    method: "PUT",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ comment }),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) throw new GoogleApiError(`reply ${res.status}`, res.status, res.status === 401);
}

export type ConnectionRow = {
  id: string;
  workspace_id: string;
  status: "pick_location" | "active" | "error";
  location_name: string | null;
  location_title: string | null;
  token_ciphertext: string;
  connected_at: string;
  last_sync_at: string | null;
};

export const CONNECTION_COLUMNS =
  "id, workspace_id, status, location_name, location_title, token_ciphertext, connected_at, last_sync_at";

export async function markConnectionError(admin: SupabaseClient, connectionId: string, message: string, revoked: boolean) {
  await admin.from("google_connections").update({
    ...(revoked ? { status: "error" } : {}),
    last_error: message.slice(0, 300),
    updated_at: new Date().toISOString(),
  }).eq("id", connectionId);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** E-mail vlasniku i menadžerima. Tiho preskače kad Resend nije podešen. */
async function emailNegativeReviews(admin: SupabaseClient, workspaceId: string, locationTitle: string | null, reviews: NormalizedReview[]) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.REVIEW_ALERT_EMAIL_FROM?.trim();
  if (!apiKey || !from || reviews.length === 0) return;

  const { data: members } = await admin
    .from("workspace_members")
    .select("user_id")
    .eq("workspace_id", workspaceId)
    .in("role", ["owner", "manager"])
    .limit(5);
  const emails: string[] = [];
  for (const member of (members ?? []) as { user_id: string }[]) {
    const { data } = await admin.auth.admin.getUserById(member.user_id);
    if (data.user?.email) emails.push(data.user.email);
  }
  if (emails.length === 0) return;

  const place = locationTitle ?? "tvoj restoran";
  const link = `${getSeoSiteUrl()}/recenzije?filter=lose`;
  const subject = reviews.length === 1
    ? `Nova loša recenzija (${reviews[0]!.rating}★) — ${place}`
    : `${reviews.length} nove loše recenzije — ${place}`;
  const lines = reviews.map((r) => `${"★".repeat(r.rating ?? 0)}${"☆".repeat(5 - (r.rating ?? 0))} ${r.reviewerName ?? "Gost"}: ${r.comment ?? "(bez komentara)"}`);
  const text = `${lines.join("\n\n")}\n\nOdgovori na vreme: ${link}`;
  const html = `${reviews.map((r, i) => `<p><strong>${escapeHtml(lines[i]!.split(":")[0]!)}</strong><br>${escapeHtml(r.comment ?? "(bez komentara)")}</p>`).join("")}<p><a href="${escapeHtml(link)}">Odgovori na recenziju</a></p>`;

  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ from, to: emails, subject, text, html }),
    signal: AbortSignal.timeout(10_000),
  }).then((res) => {
    if (!res.ok) console.error("[reviews:email]", res.status);
  }).catch((error) => console.error("[reviews:email]", error instanceof Error ? error.message : error));
}

export type SyncResult = { fetched: number; alerted: number };

/** Povuče nove/izmenjene recenzije, upiše ih i napravi upozorenja za nove loše. */
export async function syncConnection(admin: SupabaseClient, connection: ConnectionRow): Promise<SyncResult> {
  if (connection.status !== "active" || !connection.location_name) return { fetched: 0, alerted: 0 };
  const startedAt = new Date().toISOString();
  try {
    const accessToken = await accessTokenFor(openToken(connection.token_ciphertext, connection.workspace_id));
    const reviews = await fetchReviewPages(connection.location_name, accessToken, connection.last_sync_at);

    let alerted = 0;
    if (reviews.length > 0) {
      const ids = reviews.map((r) => r.googleReviewId);
      const { data: existing, error: existingError } = await admin
        .from("google_reviews")
        .select("google_review_id")
        .eq("workspace_id", connection.workspace_id)
        .in("google_review_id", ids);
      if (existingError) throw new Error(`existing ${existingError.code}`);
      const known = new Set(((existing ?? []) as { google_review_id: string }[]).map((r) => r.google_review_id));
      const toAlert = reviewsToAlert(reviews, known, connection.connected_at);

      const { data: saved, error: upsertError } = await admin
        .from("google_reviews")
        .upsert(reviews.map((r) => ({
          workspace_id: connection.workspace_id,
          google_review_id: r.googleReviewId,
          rating: r.rating,
          comment: r.comment,
          reviewer_name: r.reviewerName,
          created_at_google: r.createdAt,
          updated_at_google: r.updatedAt,
          reply_comment: r.replyComment,
          reply_updated_at: r.replyUpdatedAt,
          synced_at: startedAt,
        })), { onConflict: "workspace_id,google_review_id" })
        .select("id, google_review_id");
      if (upsertError) throw new Error(`upsert ${upsertError.code}`);

      const rowId = new Map(((saved ?? []) as { id: string; google_review_id: string }[]).map((r) => [r.google_review_id, r.id]));
      const fresh: NormalizedReview[] = [];
      for (const review of toAlert) {
        const subjectId = rowId.get(review.googleReviewId);
        if (!subjectId || !isNegative(review.rating)) continue;
        const { error } = await admin.from("alerts").insert({
          workspace_id: connection.workspace_id,
          kind: "review_negative",
          subject_id: subjectId,
          payload: {
            rating: review.rating,
            reviewer: review.reviewerName,
            excerpt: review.comment?.slice(0, 200) ?? null,
            created_at: review.createdAt,
          },
        });
        // 23505 = već postoji nepročitano upozorenje za ovu recenziju.
        if (!error) fresh.push(review);
        else if (error.code !== "23505") console.error("[reviews:alert]", error.code);
      }
      alerted = fresh.length;
      await emailNegativeReviews(admin, connection.workspace_id, connection.location_title, fresh);
    }

    await admin.from("google_connections").update({
      last_sync_at: startedAt,
      last_error: null,
      updated_at: startedAt,
    }).eq("id", connection.id);
    return { fetched: reviews.length, alerted };
  } catch (error) {
    const revoked = error instanceof GoogleApiError && error.revoked;
    const message = revoked
      ? "Google pristup je opozvan. Poveži nalog ponovo."
      : error instanceof GoogleApiError && error.status === 403
        ? "Google nije dozvolio pristup recenzijama za ovu lokaciju."
        : "Sinhronizacija nije uspela. Pokušaćemo ponovo.";
    console.error("[reviews:sync]", connection.id, error instanceof Error ? error.message : error);
    await markConnectionError(admin, connection.id, message, revoked);
    throw error;
  }
}
