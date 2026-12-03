import "server-only";
import { randomBytes, timingSafeEqual } from "node:crypto";

/** OAuth state kolačić: "<state>.<workspaceId>", httpOnly, 10 min, samo za /api/google-reviews. */
export const STATE_COOKIE = "gr_oauth";
export const STATE_COOKIE_PATH = "/api/google-reviews";
export const STATE_MAX_AGE = 600;

export function newState(): string {
  return randomBytes(24).toString("base64url");
}

/** Vraća workspaceId iz kolačića kad se state poklapa, inače null. */
export function readState(cookieValue: string | undefined, returnedState: string | null): string | null {
  if (!cookieValue || !returnedState) return null;
  const [state, workspaceId] = cookieValue.split(".");
  if (!state || !workspaceId) return null;
  const a = Buffer.from(state);
  const b = Buffer.from(returnedState);
  return a.length === b.length && timingSafeEqual(a, b) ? workspaceId : null;
}
