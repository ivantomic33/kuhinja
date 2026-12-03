import assert from "node:assert/strict";
import test from "node:test";
import { createUnsubscribeToken, verifyUnsubscribeToken } from "../lib/email/unsubscribe-token.ts";

const secret = "x".repeat(32);
const id = "3f2b1c4d-5e6f-4a1b-8c9d-0e1f2a3b4c5d";

test("unsubscribe token round-trips and rejects forgeries", () => {
  const token = createUnsubscribeToken(id, secret);
  assert.equal(verifyUnsubscribeToken(token, secret), id);
  assert.equal(verifyUnsubscribeToken(token, "y".repeat(32)), null);
  const other = "00000000-0000-4000-8000-000000000000";
  assert.equal(verifyUnsubscribeToken(`${other}.${token.split(".")[1]}`, secret), null);
  assert.equal(verifyUnsubscribeToken(`${token}.x`, secret), null);
  assert.equal(verifyUnsubscribeToken("", secret), null);
  assert.equal(verifyUnsubscribeToken(null, secret), null);
  assert.throws(() => createUnsubscribeToken("not-a-uuid", secret));
});
