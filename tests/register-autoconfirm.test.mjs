import assert from "node:assert/strict";
import test from "node:test";
import { parsePublicSettings } from "../lib/admin/public-settings.ts";
import { registerAutoConfirmed } from "../lib/auth/register-autoconfirm.ts";

const now = Date.parse("2026-12-05T12:00:00Z");

test("email confirmation is only off while the admin switch is off and resume_at is in the future", () => {
  const off = (resumeAt) =>
    parsePublicSettings({ email_confirmation_required: false, email_confirmation_resume_at: resumeAt }, now)
      .emailConfirmationRequired;
  assert.equal(off("2026-12-05T13:00:00Z"), false);
  assert.equal(off("2026-12-05T11:00:00Z"), true);
  assert.equal(off(null), true);
  assert.equal(off("not a date"), true);
  assert.equal(parsePublicSettings({ email_confirmation_required: true, email_confirmation_resume_at: "2026-12-06T00:00:00Z" }, now).emailConfirmationRequired, true);
  assert.equal(parsePublicSettings(null, now).emailConfirmationRequired, true);
});

function steps(overrides = {}) {
  const calls = [];
  return {
    calls,
    steps: {
      createConfirmedUser: async () => (calls.push("create"), null),
      isEmailTaken: (e) => e.message === "taken",
      signIn: async () => (calls.push("signIn"), { id: "u1" }),
      recordConsent: async () => (calls.push("consent"), true),
      signOut: async () => calls.push("signOut"),
      ...overrides,
    },
  };
}

test("new account: created, consent recorded, temporary session signed out", async () => {
  const { calls, steps: s } = steps();
  assert.equal(await registerAutoConfirmed(s), "ready");
  assert.deepEqual(calls, ["create", "signIn", "consent", "signOut"]);
});

test("existing address gets the same answer as a new one and no session is opened", async () => {
  const { calls, steps: s } = steps({ createConfirmedUser: async () => ({ message: "taken" }) });
  assert.equal(await registerAutoConfirmed(s), "ready");
  assert.deepEqual(calls, []);
});

test("other create errors are returned", async () => {
  const { steps: s } = steps({ createConfirmedUser: async () => ({ message: "weak password" }) });
  assert.deepEqual(await registerAutoConfirmed(s), { error: { message: "weak password" } });
});

test("session is signed out even when recording consent fails or throws", async () => {
  const failed = steps({ recordConsent: async () => false });
  assert.equal(await registerAutoConfirmed(failed.steps), "consent-retry");
  assert.equal(failed.calls.at(-1), "signOut");

  const threw = steps({ recordConsent: async () => { throw new Error("db down"); } });
  await assert.rejects(registerAutoConfirmed(threw.steps));
  assert.equal(threw.calls.at(-1), "signOut");
});
