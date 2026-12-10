import assert from "node:assert/strict";
import test from "node:test";
import loadTs from "./helpers/load-ts.cjs";

function withEnv(vars, fn) {
  const saved = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  Object.assign(process.env, vars);
  for (const [k, v] of Object.entries(vars)) if (v === undefined) delete process.env[k];
  return Promise.resolve(fn()).finally(() => {
    for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  });
}

function mockFetch(reply) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url, body: String(init.body) });
    if (reply instanceof Error) throw reply;
    return { json: async () => reply };
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

const { verifyTurnstile } = loadTs("lib/security/turnstile.ts");

test("turnstile fails closed in production without a secret, open in development", async () => {
  await withEnv({ TURNSTILE_SECRET_KEY: undefined, NODE_ENV: "production" }, async () => {
    assert.equal(await verifyTurnstile("token", null, "reservation"), false);
  });
  await withEnv({ TURNSTILE_SECRET_KEY: undefined, NODE_ENV: "development" }, async () => {
    assert.equal(await verifyTurnstile(undefined, null, "reservation"), true);
  });
});

test("turnstile rejects missing, oversized and failed tokens without trusting the client", async () => {
  await withEnv({ TURNSTILE_SECRET_KEY: "secret", NODE_ENV: "production" }, async () => {
    const fetch = mockFetch({ success: true, action: "reservation" });
    try {
      assert.equal(await verifyTurnstile(undefined, null, "reservation"), false);
      assert.equal(await verifyTurnstile("", null, "reservation"), false);
      assert.equal(await verifyTurnstile("x".repeat(2049), null, "reservation"), false);
      assert.equal(fetch.calls.length, 0);
      assert.equal(await verifyTurnstile("good", "203.0.113.7", "reservation"), true);
      assert.match(fetch.calls[0].url, /challenges\.cloudflare\.com\/turnstile\/v0\/siteverify$/);
      assert.match(fetch.calls[0].body, /secret=secret&response=good&remoteip=203\.0\.113\.7/);
    } finally { fetch.restore(); }

    for (const reply of [{ success: false }, { success: "true" }, { success: true }, { success: true, action: "login" }, new Error("network")]) {
      const f = mockFetch(reply);
      try { assert.equal(await verifyTurnstile("t", null, "reservation"), false); } finally { f.restore(); }
    }
  });
});

test("reservation action refuses before rate limits or the RPC when the bot check fails", async () => {
  const hits = [];
  const { createTableReservation } = loadTs("lib/floor/reservation-actions.ts", {
    "next/headers": { headers: async () => new Headers() },
    "next/cache": { revalidatePath: () => {} },
    "@/lib/floor/reservation-email": { emailReservationVerify: async () => {}, emailReservationOwner: async () => {} },
    "@/lib/seo/site": { getSeoSiteUrl: () => "https://example.test" },
    "@/lib/security/turnstile": { verifyTurnstile: async (token) => token === "ok" },
    "@/lib/security/rate-limit": {
      emailKey: (e) => e,
      hitRateLimit: async (rule) => { hits.push(rule); return true; },
    },
    "@/lib/supabase/admin": {
      createAdminClient: () => ({
        from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { workspace_id: "w" }, error: null }) }) }) }),
        rpc: async () => ({ data: { id: "r", workspace_id: "w", workspace_name: "V", table_name: "5", seats: 4 }, error: null }),
      }),
    },
  });
  const input = {
    tableId: "3f2b1c4d-5e6f-4a1b-8c9d-0e1f2a3b4c5d",
    email: "gost@example.com",
    phone: "+381 60 123 4567",
    startsAt: new Date(Date.now() + 86_400_000).toISOString(),
    guests: 2,
  };

  const denied = await createTableReservation(input, "bad");
  assert.equal(denied.error?.code, "FORBIDDEN");
  assert.equal(hits.length, 0);

  const ok = await createTableReservation(input, "ok");
  assert.deepEqual(ok.data, { tableName: "5" });
  assert.ok(hits.length === 3 && hits.every((rule) => rule.failClosed === true));
});
