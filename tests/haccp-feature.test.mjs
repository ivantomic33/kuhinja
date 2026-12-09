import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const loadTs = createRequire(import.meta.url)("./helpers/load-ts.cjs");
const WS = "11111111-2222-4333-8444-555555555555";

// Update 2.1 S10: HACCP follows the workspace owner's plan, never the caller's own plan.
function client(hasFeature, calls) {
  return {
    rpc: async (fn, args) => { calls.push({ fn, args }); return { data: hasFeature, error: null }; },
    from() {
      const q = {
        select() { return q; }, eq() { return q; }, gte() { return q; }, lt() { return q; }, order() { return q; },
        limit() { return q; }, range() { return q; }, insert() { return q; },
        single: async () => ({ data: { id: "entry-1" }, error: null }),
        then(resolve) { resolve({ data: [], error: null, count: 0 }); },
      };
      return q;
    },
  };
}

function exportRoute(supabase) {
  return loadTs("app/api/haccp/export/route.ts", {
    "@/lib/server/api": {
      requireExportUser: async () => ({ user: { id: "caller" }, supabase }),
      withApiErrors: (f) => f,
      actionHttpStatus: () => 403,
    },
    "@/lib/workspace/server": { requireWorkspaceMember: async () => ({ supabase, workspaceId: WS, name: "Venue" }) },
    "@/lib/admin/format": { belgradeLocalToIso: (value) => `${value}:00Z` },
    "@/lib/haccp/export-pdf": { buildHaccpPdf: async () => new Uint8Array([1]) },
  }).GET;
}

const exportUrl = `http://localhost/api/haccp/export?from=2026-12-01&to=2026-12-02&workspaceId=${WS}`;

test("HACCP export: a cook in a Pro workspace gets the PDF", async () => {
  const calls = [];
  const response = await exportRoute(client(true, calls))(new Request(exportUrl));
  assert.equal(response.status, 200);
  assert.deepEqual(calls, [{ fn: "workspace_has_feature", args: { p_workspace_id: WS, p_feature: "haccp" } }]);
});

test("HACCP export: a Free workspace gets 402 whatever the caller's own plan", async () => {
  const response = await exportRoute(client(false, []))(new Request(exportUrl));
  assert.equal(response.status, 402);
  assert.equal((await response.json()).error.message, "PDF za inspekciju je dostupan od Pro paketa.");
});

function addEntry(supabase) {
  return loadTs("lib/haccp/actions.ts", {
    "@/lib/workspace/server": { requireWorkspaceMember: async () => ({ supabase, workspaceId: WS, user: { id: "caller" } }) },
  }).addHaccpEntry;
}

const cleaning = { kind: "cleaning", workspaceId: WS, point: "Radna površina" };

test("addHaccpEntry obeys the same workspace rule", async () => {
  const calls = [];
  const allowed = await addEntry(client(true, calls))(cleaning);
  assert.deepEqual(allowed, { data: { id: "entry-1" } });
  assert.deepEqual(calls[0], { fn: "workspace_has_feature", args: { p_workspace_id: WS, p_feature: "haccp" } });

  const refused = await addEntry(client(false, []))(cleaning);
  assert.equal(refused.error.code, "UPGRADE_REQUIRED");
  assert.equal(refused.error.message, "Evidencija bezbednosti hrane je dostupna od Pro paketa.");
});
