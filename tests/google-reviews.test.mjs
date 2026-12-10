import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import loadTs from "./helpers/load-ts.cjs";
import {
  buildAuthUrl,
  isLocationName,
  locationOptions,
  normalizeReview,
  reviewStats,
  reviewsToAlert,
  shouldFetchNextPage,
  stripTranslation,
  SYNC_MAX_PAGES,
} from "../lib/reviews/google.ts";
import { decryptToken, encryptToken } from "../lib/reviews/token-crypto.ts";

const raw = (id, star, createTime, extra = {}) => ({
  reviewId: id,
  starRating: star,
  comment: "Hrana je bila hladna",
  reviewer: { displayName: "Marko" },
  createTime,
  updateTime: createTime,
  ...extra,
});

test("normalizeReview maps stars, strips Google translation and hides anonymous names", () => {
  const review = normalizeReview(raw("r1", "TWO", "2026-12-01T10:00:00Z", {
    comment: "Cold food (Translated by Google)\n\n(Original)\nHladna hrana",
    reviewer: { displayName: "A Google user", isAnonymous: true },
    reviewReply: { comment: "Izvinite", updateTime: "2026-12-02T08:00:00Z" },
  }));
  assert.equal(review.rating, 2);
  assert.equal(review.comment, "Hladna hrana");
  assert.equal(review.reviewerName, null);
  assert.equal(review.replyComment, "Izvinite");
  assert.equal(review.createdAt, "2026-12-01T10:00:00.000Z");
});

test("normalizeReview rejects reviews without id or valid date", () => {
  assert.equal(normalizeReview({ starRating: "FIVE", createTime: "2026-12-01T10:00:00Z" }), null);
  assert.equal(normalizeReview({ reviewId: "x", createTime: "not a date" }), null);
  assert.equal(normalizeReview(raw("x", "STAR_RATING_UNSPECIFIED", "2026-12-01T10:00:00Z")).rating, null);
});

test("stripTranslation keeps text without a translation block", () => {
  assert.equal(stripTranslation("Odlično!"), "Odlično!");
  assert.equal(stripTranslation("Great (Translated by Google) Super"), "Great");
});

test("reviewsToAlert only alerts new 1–3★ reviews written after connecting", () => {
  const reviews = [
    normalizeReview(raw("old-bad", "ONE", "2026-11-01T10:00:00Z")),
    normalizeReview(raw("new-bad", "THREE", "2026-12-02T10:00:00Z")),
    normalizeReview(raw("new-good", "FOUR", "2026-12-02T10:00:00Z")),
    normalizeReview(raw("known-bad", "ONE", "2026-12-02T11:00:00Z")),
  ];
  const out = reviewsToAlert(reviews, new Set(["known-bad"]), "2026-12-01T00:00:00Z");
  assert.deepEqual(out.map((r) => r.googleReviewId), ["new-bad"]);
});

test("shouldFetchNextPage stops at already-synced reviews and at the page cap", () => {
  const page = [normalizeReview(raw("a", "FIVE", "2026-12-02T10:00:00Z")), normalizeReview(raw("b", "FIVE", "2026-11-20T10:00:00Z"))];
  assert.equal(shouldFetchNextPage(page, null, 1), true);
  assert.equal(shouldFetchNextPage(page, "2026-12-01T00:00:00Z", 1), false);
  assert.equal(shouldFetchNextPage(page, "2026-11-01T00:00:00Z", 1), true);
  assert.equal(shouldFetchNextPage(page, null, SYNC_MAX_PAGES), false);
  assert.equal(shouldFetchNextPage([], null, 1), false);
});

test("locationOptions builds v4 resource names and drops malformed entries", () => {
  const out = locationOptions("accounts/123", [
    { name: "locations/9", title: "Bistro", storefrontAddress: { addressLines: ["Knez Mihailova 1"], locality: "Beograd" } },
    { name: "accounts/1/locations/2", title: "Bad" },
    { name: "locations/10" },
  ]);
  assert.deepEqual(out, [
    { name: "accounts/123/locations/9", title: "Bistro", address: "Knez Mihailova 1, Beograd" },
    { name: "accounts/123/locations/10", title: "Bez naziva", address: null },
  ]);
  assert.deepEqual(locationOptions("accounts/../x", [{ name: "locations/1" }]), []);
  assert.equal(isLocationName("accounts/1/locations/2"), true);
  assert.equal(isLocationName("accounts/1/locations/2/../3"), false);
});

test("buildAuthUrl asks for offline access, consent and the business scope", () => {
  const url = new URL(buildAuthUrl({ clientId: "cid", redirectUri: "https://app.test/api/google-reviews/callback", state: "s1" }));
  assert.equal(url.origin, "https://accounts.google.com");
  assert.equal(url.searchParams.get("access_type"), "offline");
  assert.equal(url.searchParams.get("prompt"), "consent");
  assert.equal(url.searchParams.get("state"), "s1");
  assert.ok(url.searchParams.get("scope").includes("https://www.googleapis.com/auth/business.manage"));
});

test("reviewStats averages ratings and counts the last 30 days", () => {
  const now = new Date("2026-12-03T12:00:00Z");
  const stats = reviewStats([
    { id: "1", rating: 5, createdAt: "2026-12-01T00:00:00Z", replyComment: "Hvala" },
    { id: "2", rating: 2, createdAt: "2026-11-30T00:00:00Z", replyComment: null },
    { id: "3", rating: 4, createdAt: "2026-09-01T00:00:00Z", replyComment: null },
    { id: "4", rating: null, createdAt: "2026-12-02T00:00:00Z", replyComment: "ok" },
  ], now);
  assert.deepEqual(stats, { average: 3.7, total: 4, last30: 3, negative30: 1, unreplied: 2 });
  assert.equal(reviewStats([], now).average, null);
});

test("token crypto round-trips and binds the ciphertext to the workspace", () => {
  const key = randomBytes(32).toString("base64");
  const sealed = encryptToken("1//refresh-token", key, "ws-1");
  assert.ok(sealed.startsWith("v1."));
  assert.ok(!sealed.includes("refresh-token"));
  assert.equal(decryptToken(sealed, key, "ws-1"), "1//refresh-token");
  assert.throws(() => decryptToken(sealed, key, "ws-2"));
  assert.throws(() => decryptToken(sealed, randomBytes(32).toString("base64"), "ws-1"));
  assert.throws(() => encryptToken("x", "short", "ws-1"), /32 bytes/);
});

test("OAuth callback redirects and clears the state cookie when the session check fails", async () => {
  const { NextRequest } = await import("next/server.js");
  const { GET } = loadTs("app/api/google-reviews/callback/route.ts", {
    "@/lib/server/api": { requireApiUser: async () => ({ error: { code: "RATE_LIMITED", message: "x", status: 429 } }), withApiErrors: (f) => f },
    "@/lib/auth/origin": { authOrigin: () => "https://app.test" },
    "@/lib/reviews/oauth-state": { readState: () => "11111111-2222-4333-8444-555555555555", STATE_COOKIE: "gr_state", STATE_COOKIE_PATH: "/api/google-reviews" },
    "@/lib/reviews/google-server": {},
    "@/lib/workspace/server": {},
  });
  const response = await GET(new NextRequest("https://app.test/api/google-reviews/callback?state=s&code=c&scope=https://www.googleapis.com/auth/business.manage"));
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), "https://app.test/recenzije?error=rate");
  assert.match(response.headers.get("set-cookie") ?? "", /gr_state=;.*Max-Age=0/i);
});

test("OAuth callback reports missing Business Profile API access (quota 0) instead of a generic error", async () => {
  const { NextRequest } = await import("next/server.js");
  class GoogleApiError extends Error {
    constructor(message, status) { super(message); this.status = status; }
  }
  const workspaceId = "11111111-2222-4333-8444-555555555555";
  const { GET } = loadTs("app/api/google-reviews/callback/route.ts", {
    "@/lib/server/api": { requireApiUser: async () => ({ user: { id: "u1" } }), withApiErrors: (f) => f },
    "@/lib/auth/origin": { authOrigin: () => "https://app.test" },
    "@/lib/reviews/oauth-state": { readState: () => workspaceId, STATE_COOKIE: "gr_state", STATE_COOKIE_PATH: "/api/google-reviews" },
    "@/lib/reviews/google-server": {
      GoogleApiError,
      exchangeCode: async () => ({ access_token: "a", refresh_token: "r" }),
      googleEmail: async () => null,
      listLocations: async () => { throw new GoogleApiError("GET /v1/accounts 429 RATE_LIMIT_EXCEEDED", 429); },
    },
    "@/lib/workspace/server": { requireWorkspaceMember: async () => ({ workspaceId, user: { id: "u1" } }) },
  });
  const original = console.error;
  console.error = () => {};
  try {
    const response = await GET(new NextRequest("https://app.test/api/google-reviews/callback?state=s&code=c&scope=https://www.googleapis.com/auth/business.manage"));
    assert.equal(response.headers.get("location"), "https://app.test/recenzije?error=api_access");
  } finally {
    console.error = original;
  }
});
