import assert from "node:assert/strict";
import test from "node:test";
import { uploadTooLarge } from "../lib/security/body-size.ts";

const req = (length) =>
  new Request("http://localhost/", { method: "POST", headers: length == null ? {} : { "content-length": length } });

test("uploads need a declared Content-Length at or under the limit", () => {
  assert.equal(uploadTooLarge(req("100"), 100), false);
  assert.equal(uploadTooLarge(req("101"), 100), true);
  assert.equal(uploadTooLarge(req(null), 100), true);
  assert.equal(uploadTooLarge(req("-1"), 100), true);
  assert.equal(uploadTooLarge(req("1e3"), 100000), true);
});

// Update 2.1 S14: the Paddle webhook refuses oversized bodies before verifying.
import { createRequire } from "node:module";
import { z } from "zod";

const loadTs = createRequire(import.meta.url)("./helpers/load-ts.cjs");

function loadWebhook(verifierCalls) {
  return loadTs("app/api/webhooks/paddle/route.ts", {
    "@/lib/billing/apply-paddle-snapshot": {},
    "@/lib/supabase/admin": {},
    "@/lib/paddle/config": {
      getPaddleConfig: () => ({ PADDLE_WEBHOOK_SECRET: "test-only" }),
      paddleId: (prefix) => z.string().startsWith(`${prefix}_`),
    },
    "@/lib/paddle/sdk": {
      paddleSdk: () => ({ webhooks: { isSignatureValid: async () => { verifierCalls.push(1); return false; } } }),
    },
  }).POST;
}

const webhook = (body, length) => new Request("http://localhost/api/webhooks/paddle", {
  method: "POST",
  headers: { "paddle-signature": "ts=1;h1=x", ...(length == null ? {} : { "content-length": String(length) }) },
  body,
});

test("a 300 KB Paddle webhook gets 413 and is never verified", async () => {
  const calls = [];
  const POST = loadWebhook(calls);
  const body = "x".repeat(300 * 1024);
  assert.equal((await POST(webhook(body, body.length))).status, 413);
  assert.equal((await POST(webhook(body, null))).status, 413);
  assert.deepEqual(calls, []);
});

test("a small Paddle webhook still reaches signature verification", async () => {
  const calls = [];
  const POST = loadWebhook(calls);
  const body = JSON.stringify({ event_id: "evt_1" });
  assert.equal((await POST(webhook(body, body.length))).status, 400);
  assert.equal(calls.length, 1);
});
