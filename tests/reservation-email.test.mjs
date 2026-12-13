import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import loadTs from "./helpers/load-ts.cjs";

// Update 2.1, group 3: double opt-in for public reservations.
const workspaceId = "3f2b1c4d-5e6f-4a1b-8c9d-0e1f2a3b4c5d";
const tableId = "4a2b1c4d-5e6f-4a1b-8c9d-0e1f2a3b4c5d";

function mailModule(sent) {
  return loadTs("lib/floor/reservation-email.ts", {
    "@/lib/email/resend": { escapeHtml: (x) => x, sendResendEmail: async (tag, mail) => { sent.push({ tag, ...mail }); return true; } },
    "@/lib/seo/site": { getSeoSiteUrl: () => "https://example.test" },
  });
}

test("guest verification mail has no Reply-To, no guest note and carries the confirm link", async () => {
  const sent = [];
  await mailModule(sent).emailReservationVerify(
    { venue: "Kafana", table: "5", seats: 4, startsAt: "2027-01-01T18:00:00Z", guests: 2, email: "gost@example.test" },
    "https://example.test/rezervacije/potvrda?t=abc",
  );
  assert.equal(sent.length, 1);
  const [mail] = sent;
  assert.deepEqual(mail.to, ["gost@example.test"]);
  assert.equal(mail.replyTo, undefined);
  assert.doesNotMatch(mail.text, /Napomena/);
  assert.match(mail.text, /https:\/\/example\.test\/rezervacije\/potvrda\?t=abc/);
  assert.match(mail.text, /15 minuta/);
});

test("owner mail goes to owners only, with the guest as Reply-To", async () => {
  const sent = [];
  const calls = [];
  // Update 2.1 O4: one RPC for all recipients, no per-member getUserById.
  const admin = {
    rpc: async (fn, args) => { calls.push({ fn, args }); return { data: ["owner@example.test"], error: null }; },
    auth: { admin: { getUserById: async () => { throw new Error("must not run"); } } },
  };
  await mailModule(sent).emailReservationOwner(admin, workspaceId, {
    venue: "Kafana", table: "5", seats: 4, startsAt: "2027-01-01T18:00:00Z", guests: 2, email: "gost@example.test", phone: "060123456", note: "prozor",
  });
  assert.deepEqual(calls, [{ fn: "workspace_owner_emails", args: { p_workspace_id: workspaceId } }]);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].to, ["owner@example.test"]);
  assert.equal(sent[0].replyTo, "gost@example.test");
});

test("no owner mail when the recipient lookup fails", async () => {
  const sent = [];
  const admin = { rpc: async () => ({ data: null, error: { message: "boom" } }) };
  await mailModule(sent).emailReservationOwner(admin, workspaceId, {
    venue: "Kafana", table: "5", seats: 4, startsAt: "2027-01-01T18:00:00Z", guests: 2, email: "gost@example.test", phone: "060123456", note: "",
  });
  assert.equal(sent.length, 0);
});

function actions({ hit = async () => true, rpc, mails = [] } = {}) {
  const calls = [];
  const mod = loadTs("lib/floor/reservation-actions.ts", {
    "next/headers": { headers: async () => new Headers() },
    "next/cache": { revalidatePath: () => {} },
    "@/lib/floor/reservation-email": {
      emailReservationVerify: async (r, url) => { mails.push({ kind: "verify", r, url }); },
      emailReservationOwner: async (_admin, ws, r) => { mails.push({ kind: "owner", ws, r }); },
    },
    "@/lib/security/turnstile": { verifyTurnstile: async () => true },
    "@/lib/security/rate-limit": { emailKey: (e) => e, hitRateLimit: hit },
    "@/lib/seo/site": { getSeoSiteUrl: () => "https://example.test" },
    "@/lib/supabase/admin": {
      createAdminClient: () => ({
        from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { workspace_id: workspaceId }, error: null }) }) }) }),
        rpc: async (name, args) => { calls.push({ name, args }); return rpc(name, args); },
      }),
    },
  });
  return { mod, calls, mails };
}

const input = () => ({
  tableId,
  email: "gost@example.com",
  phone: "+381 60 123 4567",
  startsAt: new Date(Date.now() + 86_400_000).toISOString(),
  guests: 2,
});

test("reservation sends only the verification mail; the RPC gets the token's hash", async () => {
  const { mod, calls, mails } = actions({
    rpc: async () => ({ data: { id: "r", workspace_id: workspaceId, workspace_name: "Kafana", table_name: "5", seats: 4 }, error: null }),
  });
  const result = await mod.createTableReservation(input(), "ok");
  assert.deepEqual(result.data, { tableName: "5" });
  assert.equal(mails.length, 1);
  assert.equal(mails[0].kind, "verify");
  const token = new URL(mails[0].url).searchParams.get("t");
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(calls[0].args.p_token_hash, createHash("sha256").update(token).digest("hex"));
});

test("per-venue limit refuses before the RPC", async () => {
  const seen = [];
  const { mod, calls } = actions({
    hit: async (rule, key) => { seen.push([rule.bucket, key]); return rule.bucket !== "reservation:venue"; },
    rpc: async () => { throw new Error("must not run"); },
  });
  const result = await mod.createTableReservation(input(), "ok");
  assert.equal(result.error?.code, "RATE_LIMITED");
  assert.equal(calls.length, 0);
  assert.deepEqual(seen.at(-1), ["reservation:venue", workspaceId]);
});

test("the per-email cap maps to a Serbian message", async () => {
  const { mod } = actions({ rpc: async () => ({ data: null, error: { code: "P0001", message: "TOO_MANY_RESERVATIONS" } }) });
  const result = await mod.createTableReservation(input(), "ok");
  assert.equal(result.error?.code, "LIMIT_REACHED");
  assert.equal(result.error?.message, "Već imaš aktivne rezervacije u ovom lokalu.");
});

test("confirmation: a malformed token never reaches the database", async () => {
  const { mod, calls } = actions({ rpc: async () => { throw new Error("must not run"); } });
  for (const bad of [undefined, "", "short", "x".repeat(44), `${"a".repeat(42)}!`]) {
    const result = await mod.confirmTableReservation(bad);
    assert.equal(result.error?.message, "Link je istekao. Rezerviši ponovo.");
  }
  assert.equal(calls.length, 0);
});

test("confirmation: expired link, first confirm emails the owner, a repeat does not", async () => {
  const token = "A".repeat(43);
  const mails = [];
  let reply = { data: null, error: { code: "P0001", message: "RESERVATION_EXPIRED" } };
  const { mod, calls } = actions({ rpc: async () => reply, mails });

  const expired = await mod.confirmTableReservation(token);
  assert.equal(expired.error?.message, "Link je istekao. Rezerviši ponovo.");
  assert.match(calls[0].args.p_token_hash, /^[0-9a-f]{64}$/);
  assert.equal(mails.length, 0);

  reply = {
    data: { already: false, workspace_id: workspaceId, workspace_name: "Kafana", table_name: "5", seats: 4, starts_at: "2027-01-01T18:00:00Z", guests: 2, email: "gost@example.com", phone: "060", note: "" },
    error: null,
  };
  const ok = await mod.confirmTableReservation(token);
  assert.deepEqual(ok.data, { venue: "Kafana" });
  assert.equal(mails.length, 1);
  assert.equal(mails[0].kind, "owner");
  assert.equal(mails[0].ws, workspaceId);

  reply = { data: { already: true }, error: null };
  const again = await mod.confirmTableReservation(token);
  assert.deepEqual(again.data, { venue: null });
  assert.equal(mails.length, 1);
});
