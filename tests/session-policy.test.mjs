import assert from "node:assert/strict";
import test from "node:test";
import { decodeJwtPayload, mfaClearedByClaims, mfaPending, SESSION_MAX_AGE_S, sessionExpired } from "../lib/auth/session-policy.ts";
import { mergeSupabaseCookieOptions } from "../lib/supabase/cookie-options.ts";

const now = 2_000_000_000;

test("sessions end 7 days after the first sign-in step", () => {
  assert.equal(sessionExpired({ amr: [{ method: "password", timestamp: now - SESSION_MAX_AGE_S + 60 }] }, now), false);
  assert.equal(sessionExpired({ amr: [{ method: "password", timestamp: now - SESSION_MAX_AGE_S - 1 }] }, now), true);
  // A later TOTP step does not extend the session.
  assert.equal(sessionExpired({ amr: [{ method: "totp", timestamp: now }, { method: "oauth", timestamp: now - SESSION_MAX_AGE_S - 1 }] }, now), true);
  assert.equal(sessionExpired({ amr: ["password"] }, now), false);
  assert.equal(sessionExpired(null, now), false);
});

test("mfa is pending only with a verified factor and aal1", () => {
  assert.equal(mfaPending("aal1", [{ status: "verified" }]), true);
  assert.equal(mfaPending("aal2", [{ status: "verified" }]), false);
  assert.equal(mfaPending("aal1", [{ status: "unverified" }]), false);
  assert.equal(mfaPending(undefined, undefined), false);
});

test("claims settle MFA only for aal2 or a signed no-factor claim", () => {
  assert.equal(mfaClearedByClaims({ aal: "aal2" }), true);
  assert.equal(mfaClearedByClaims({ aal: "aal1", mfa_enrolled: false }), true);
  // Enrolled at aal1, or a token minted before the claim existed: ask the database.
  assert.equal(mfaClearedByClaims({ aal: "aal1", mfa_enrolled: true }), false);
  assert.equal(mfaClearedByClaims({ aal: "aal1" }), false);
  assert.equal(mfaClearedByClaims(null), false);
});

test("decodeJwtPayload reads base64url payloads", () => {
  const payload = Buffer.from(JSON.stringify({ aal: "aal2", n: "ü?>" })).toString("base64url");
  assert.deepEqual(decodeJwtPayload(`h.${payload}.s`), { aal: "aal2", n: "ü?>" });
  assert.equal(decodeJwtPayload("garbage"), null);
  assert.equal(decodeJwtPayload(undefined), null);
});

test("remember off makes session cookies but keeps deletions", () => {
  assert.equal(mergeSupabaseCookieOptions({ maxAge: 400 }, false).maxAge, undefined);
  assert.equal(mergeSupabaseCookieOptions({ maxAge: 0 }, false).maxAge, 0);
  assert.equal(mergeSupabaseCookieOptions({ maxAge: 400 }, true).maxAge, 400);
});
