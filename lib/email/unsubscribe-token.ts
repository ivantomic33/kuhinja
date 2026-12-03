import { createHmac, timingSafeEqual } from "node:crypto";

// No expiry on purpose: an unsubscribe link in an old email must keep working.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sign(userId: string, secret: string) {
  return createHmac("sha256", secret).update(`marketing-unsubscribe\n${userId.toLowerCase()}`).digest("base64url");
}

/** `<userId>.<hmac>` for the marketing unsubscribe link (no login needed). */
export function createUnsubscribeToken(userId: string, secret: string) {
  if (!UUID.test(userId)) throw new Error("Invalid user id.");
  return `${userId.toLowerCase()}.${sign(userId, secret)}`;
}

/** Returns the user id for a valid token, otherwise null. */
export function verifyUnsubscribeToken(token: string | null | undefined, secret: string): string | null {
  if (!token || token.length > 200) return null;
  const [userId, mac, extra] = token.split(".");
  if (extra !== undefined || !userId || !mac || !UUID.test(userId)) return null;
  const expected = Buffer.from(sign(userId, secret));
  const given = Buffer.from(mac);
  return expected.length === given.length && timingSafeEqual(expected, given) ? userId.toLowerCase() : null;
}
