import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const loadTs = require("./helpers/load-ts.cjs");

function load(calls) {
  return loadTs("lib/auth/login-events.ts", {
    "@/lib/supabase/admin": {
      createAdminClient: () => ({ rpc: async (fn, args) => { calls.push({ fn, args }); return { error: null }; } }),
    },
    "@/lib/security/client-ip": { clientIp: (headers) => headers.get("x-real-ip") },
  }).recordLoginEvent;
}

// Update 2.1 S19: the audit IP comes from the request, written via service_role.
test("login event uses the verified session and the request IP", async () => {
  const calls = [];
  const record = load(calls);
  const supabase = { auth: { getClaims: async () => ({ data: { claims: { sub: "u1", session_id: "s1" } }, error: null }) } };
  await record(supabase, new Headers({ "x-real-ip": "203.0.113.7", "user-agent": "UA" }));
  assert.deepEqual(calls, [{
    fn: "login_event_record_for",
    args: { p_user_id: "u1", p_session_id: "s1", p_ip: "203.0.113.7", p_user_agent: "UA" },
  }]);
});

test("login event is skipped without a session id and never throws", async () => {
  const calls = [];
  const record = load(calls);
  await record({ auth: { getClaims: async () => ({ data: { claims: { sub: "u1" } }, error: null }) } }, new Headers());
  await record({ auth: { getClaims: async () => { throw new Error("boom"); } } }, new Headers());
  assert.deepEqual(calls, []);
});
