/**
 * Google recenzije — čista logika (bez runtime importa iz aplikacije, testira se
 * direktno u node --test). Mrežni pozivi su u google-server.ts.
 */

export const GOOGLE_REVIEWS_SCOPE = "https://www.googleapis.com/auth/business.manage";
/** 1–3★ = loša recenzija (obaveštenje). */
export const NEGATIVE_MAX_RATING = 3;
export const REPLY_MAX_LENGTH = 4096;
/** Sinhronizacija čita najviše ovoliko strana po vezi (50 recenzija po strani). */
export const SYNC_MAX_PAGES = 4;

const STAR: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };

/** Oblik recenzije iz Google My Business v4 API-ja (samo polja koja koristimo). */
export type GoogleApiReview = {
  name?: string;
  reviewId?: string;
  reviewer?: { displayName?: string; isAnonymous?: boolean };
  starRating?: string;
  comment?: string;
  createTime?: string;
  updateTime?: string;
  reviewReply?: { comment?: string; updateTime?: string };
};

export type NormalizedReview = {
  googleReviewId: string;
  rating: number | null;
  comment: string | null;
  reviewerName: string | null;
  createdAt: string;
  updatedAt: string;
  replyComment: string | null;
  replyUpdatedAt: string | null;
};

export type LocationOption = { name: string; title: string; address: string | null };

export type StoredReview = {
  id: string;
  rating: number | null;
  createdAt: string;
  replyComment: string | null;
};

export type ReviewStats = {
  average: number | null;
  total: number;
  last30: number;
  negative30: number;
  unreplied: number;
};

function isoOrNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

function clip(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

/** Google dodaje "(Translated by Google)" blok — čuvamo samo original. */
export function stripTranslation(comment: string): string {
  const original = comment.match(/\(Original\)\s*([\s\S]*)$/);
  if (original?.[1]?.trim()) return original[1].trim();
  return comment.replace(/\s*\(Translated by Google\)[\s\S]*$/, "").trim();
}

export function parseStarRating(value: unknown): number | null {
  return typeof value === "string" ? STAR[value] ?? null : null;
}

export function isNegative(rating: number | null): boolean {
  return rating !== null && rating <= NEGATIVE_MAX_RATING;
}

/** Validira i normalizuje recenziju iz API-ja; null kad nedostaju obavezna polja. */
export function normalizeReview(raw: GoogleApiReview): NormalizedReview | null {
  const id = clip(raw.reviewId, 300);
  const createdAt = isoOrNull(raw.createTime);
  if (!id || !createdAt) return null;
  const comment = clip(raw.comment, 10_000);
  return {
    googleReviewId: id,
    rating: parseStarRating(raw.starRating),
    comment: comment ? stripTranslation(comment) || null : null,
    reviewerName: raw.reviewer?.isAnonymous ? null : clip(raw.reviewer?.displayName, 200),
    createdAt,
    updatedAt: isoOrNull(raw.updateTime) ?? createdAt,
    replyComment: clip(raw.reviewReply?.comment, REPLY_MAX_LENGTH),
    replyUpdatedAt: isoOrNull(raw.reviewReply?.updateTime),
  };
}

/**
 * Nove loše recenzije za obaveštenje: nisu već u bazi i napisane su posle
 * povezivanja (stare recenzije pri prvoj sinhronizaciji ne pale alarm).
 */
export function reviewsToAlert(
  reviews: readonly NormalizedReview[],
  knownIds: ReadonlySet<string>,
  connectedAt: string,
): NormalizedReview[] {
  const since = Date.parse(connectedAt);
  return reviews.filter((review) =>
    !knownIds.has(review.googleReviewId)
    && isNegative(review.rating)
    && Date.parse(review.createdAt) >= since,
  );
}

/**
 * Strane stižu po updateTime opadajuće. Kad strana sadrži recenziju izmenjenu pre
 * poslednje sinhronizacije, ostatak je već u bazi.
 */
export function shouldFetchNextPage(
  page: readonly NormalizedReview[],
  lastSyncAt: string | null,
  pagesRead: number,
): boolean {
  if (pagesRead >= SYNC_MAX_PAGES || page.length === 0) return false;
  if (!lastSyncAt) return true;
  const since = Date.parse(lastSyncAt);
  return page.every((review) => Date.parse(review.updatedAt) > since);
}

type ApiLocation = {
  name?: string;
  title?: string;
  storefrontAddress?: { addressLines?: string[]; locality?: string };
};

/** "accounts/1" + "locations/2" → "accounts/1/locations/2" (v4 resource name). */
export function locationOptions(accountName: string, locations: readonly ApiLocation[]): LocationOption[] {
  if (!/^accounts\/\d+$/.test(accountName)) return [];
  return locations.flatMap((location) => {
    const match = location.name?.match(/^locations\/(\d+)$/);
    if (!match) return [];
    const address = [...(location.storefrontAddress?.addressLines ?? []), location.storefrontAddress?.locality]
      .filter((part): part is string => !!part?.trim())
      .join(", ");
    return [{
      name: `${accountName}/locations/${match[1]}`,
      title: clip(location.title, 200) ?? "Bez naziva",
      address: address ? address.slice(0, 300) : null,
    }];
  });
}

export function isLocationName(value: unknown): value is string {
  return typeof value === "string" && /^accounts\/\d+\/locations\/\d+$/.test(value);
}

export function buildAuthUrl(input: { clientId: string; redirectUri: string; state: string }): string {
  const params = new URLSearchParams({
    client_id: input.clientId,
    redirect_uri: input.redirectUri,
    response_type: "code",
    scope: `openid email ${GOOGLE_REVIEWS_SCOPE}`,
    access_type: "offline",
    // consent → Google uvek vraća refresh token, i pri ponovnom povezivanju.
    prompt: "consent",
    include_granted_scopes: "true",
    state: input.state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function reviewStats(reviews: readonly StoredReview[], now = new Date()): ReviewStats {
  const since = now.getTime() - 30 * 86_400_000;
  let sum = 0;
  let rated = 0;
  let last30 = 0;
  let negative30 = 0;
  let unreplied = 0;
  for (const review of reviews) {
    if (review.rating !== null) {
      sum += review.rating;
      rated += 1;
    }
    if (Date.parse(review.createdAt) >= since) {
      last30 += 1;
      if (isNegative(review.rating)) negative30 += 1;
    }
    if (review.replyComment === null) unreplied += 1;
  }
  return {
    average: rated ? Math.round((sum / rated) * 10) / 10 : null,
    total: reviews.length,
    last30,
    negative30,
    unreplied,
  };
}
