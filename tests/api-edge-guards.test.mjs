import assert from "node:assert/strict";
import test from "node:test";
import loadTs from "./helpers/load-ts.cjs";
import { z } from "zod";

test("legacy account deletion stops oversized chunked JSON before parsing", async () => {
  const { readDeletionBody } = loadTs("supabase/functions/_shared/deletion-guards.ts");
  let cancelled = false;
  const body = new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(600)); controller.enqueue(new Uint8Array(600)); },
    cancel() { cancelled = true; },
  });
  assert.deepEqual(await readDeletionBody(new Request("https://example.test", { method: "POST", body, duplex: "half" })), { error: "PAYLOAD_TOO_LARGE" });
  assert.equal(cancelled, true);
  assert.deepEqual(await readDeletionBody(new Request("https://example.test", { method: "POST", body: JSON.stringify({ confirmation: "OBRIŠI" }) })), { body: { confirmation: "OBRIŠI" } });
});

test("legacy deletion rate guard fails closed and hashes user ids", async () => {
  const { allowDeletionAttempt } = loadTs("supabase/functions/_shared/deletion-guards.ts");
  const calls = [];
  const admin = { rpc: async (name, params) => { calls.push({ name, params }); return { data: true, error: null }; } };
  assert.equal(await allowDeletionAttempt(admin, "user-id", undefined), false);
  assert.equal(await allowDeletionAttempt(admin, "user-id", "x".repeat(32)), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].params.p_bucket, "delete:user");
  assert.match(calls[0].params.p_key_hash, /^[a-f0-9]{64}$/);
  assert.equal(await allowDeletionAttempt({ rpc: async () => ({ data: null, error: { code: "XX000" } }) }, "user-id", "x".repeat(32)), false);
});

test("legacy bearer deletion refuses an MFA user before touching billing", async () => {
  const previous = globalThis.Deno;
  let handler;
  let billingCalls = 0;
  globalThis.Deno = {
    env: { get: (key) => key === "RATE_LIMIT_HMAC_KEY" ? "x".repeat(32) : "fake" },
    serve: (callback) => { handler = callback; },
  };
  try {
    loadTs("supabase/functions/delete-account/index.ts", {
      "https://esm.sh/zod@4.6.7": { z },
      "https://esm.sh/@supabase/supabase-js@2.49.8": { createClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: "user", factors: [{ status: "verified" }] } }, error: null }) }, rpc: async () => { billingCalls++; return { data: true, error: null }; } }) },
    });
    const claims = Buffer.from(JSON.stringify({ session_id: "00000000-0000-4000-8000-000000000001", aal: "aal1" })).toString("base64url");
    const response = await handler(new Request("https://example.test", { method: "POST", headers: { Authorization: `Bearer h.${claims}.s` }, body: JSON.stringify({ confirmation: "OBRIŠI" }) }));
    assert.equal(response.status, 403);
    assert.equal((await response.json()).error, "MFA_REQUIRED");
    assert.equal(billingCalls, 0);
  } finally {
    if (previous === undefined) delete globalThis.Deno; else globalThis.Deno = previous;
  }
});
