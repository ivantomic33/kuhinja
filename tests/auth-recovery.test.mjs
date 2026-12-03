import assert from "node:assert/strict";
import test from "node:test";
import { hasFreshRecoveryAmr, RECOVERY_WINDOW_SECONDS } from "../lib/auth/recovery.ts";

const now = 2_000_000_000;

test("only a fresh recovery/otp amr entry allows a password reset without re-auth", () => {
  assert.equal(hasFreshRecoveryAmr([{ method: "recovery", timestamp: now - 60 }], now), true);
  assert.equal(hasFreshRecoveryAmr([{ method: "password", timestamp: now - 600 }, { method: "otp", timestamp: now - 10 }], now), true);
  assert.equal(hasFreshRecoveryAmr([{ method: "recovery", timestamp: now - RECOVERY_WINDOW_SECONDS - 1 }], now), false);
  assert.equal(hasFreshRecoveryAmr([{ method: "password", timestamp: now }], now), false);
  assert.equal(hasFreshRecoveryAmr([{ method: "oauth", timestamp: now }], now), false);
  assert.equal(hasFreshRecoveryAmr(["recovery"], now), false);
  assert.equal(hasFreshRecoveryAmr([{ method: "recovery" }], now), false);
  assert.equal(hasFreshRecoveryAmr(undefined, now), false);
});

