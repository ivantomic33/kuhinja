import assert from "node:assert/strict";
import test from "node:test";
import loadTs from "./helpers/load-ts.cjs";

const workspaceId = "11111111-1111-4111-8111-111111111111";
const ingredientId = "22222222-2222-4222-8222-222222222222";
const orderId = "33333333-3333-4333-8333-333333333333";
const requestId = "44444444-4444-4444-8444-444444444444";
const ingredient = { id: ingredientId, workspace_id: workspaceId, name: "Salt", unit: "kg", par_level: 5, current_stock: 0, supplier_id: null, pack_size: null };

function harness({ ingredients = [ingredient], requests = [], failure = null } = {}) {
  const writes = [];
  const reads = [];
  const rpcCalls = [];
  const supabase = {
    from(table) {
      const state = { table, filters: [], ids: [], first: 0, last: Infinity, single: false };
      const query = new Proxy({}, { get(_, method) {
        if (method === "then") return (resolve, reject) => Promise.resolve().then(() => {
          reads.push(state);
          const tables = { ingredients, stock_requests: requests, stock_levels: [], purchase_orders: [{ id: orderId, workspace_id: workspaceId, status: "nacrt" }] };
          const rows = (tables[table] ?? []).filter((row) => state.filters.every(([key, value]) => row[key] === value) && state.ids.every(([key, ids]) => ids.includes(row[key])));
          return { data: state.single ? rows[0] ?? null : rows.slice(state.first, state.last + 1), error: null };
        }).then(resolve, reject);
        return (...args) => {
          if (["insert", "update", "delete"].includes(method)) writes.push({ table, method, value: args[0] });
          if (method === "eq") state.filters.push(args);
          if (method === "in") state.ids.push(args);
          if (method === "range") [state.first, state.last] = args;
          if (method === "limit") state.last = args[0] - 1;
          if (method === "single" || method === "maybeSingle") state.single = true;
          return query;
        };
      } });
      return query;
    },
    async rpc(name, args) {
      rpcCalls.push({ name, args });
      if (name === "is_member" || name === "workspace_has_feature") return { data: true, error: null };
      if (name === "create_purchase_order_drafts") return failure ? { data: null, error: failure } : { data: [orderId], error: null };
      if (name === "replace_purchase_order_draft_items") return failure ? { data: null, error: failure } : { data: orderId, error: null };
      return { data: 1, error: null };
    },
  };
  const module = loadTs("lib/purchase-orders/actions.ts", {
    "next/cache": { revalidatePath() {} },
    "@/lib/supabase/server": { createClient: async () => supabase },
    "@/lib/admin/gate": { getRequestGate: async () => ({}), gateBlocks: () => null },
    "@/lib/server/action": {
      ...loadTs("lib/server/action.ts", { "@/lib/supabase/server": {}, "@/lib/admin/gate": {} }),
      requireActionUser: async () => ({ user: { id: "user" }, supabase }),
    },
  });
  return { ...module, reads, writes, rpcCalls };
}

test("replacing draft items uses one transaction and does not delete before a failed insert", async () => {
  const h = harness({ failure: { code: "23514", message: "sensitive constraint detail" } });
  const result = await h.replacePurchaseOrderDraftItems({ orderId, items: [{ ingredientId, ingredientName: "Salt", unit: "kg", qtyOrdered: 1.2345 }] });
  assert.equal(result.error?.code, "INTERNAL_ERROR");
  assert.doesNotMatch(result.error.message, /sensitive/);
  assert.equal(h.writes.length, 0);
  const transaction = h.rpcCalls.find((call) => call.name === "replace_purchase_order_draft_items");
  assert.equal(transaction.args.p_items[0].qty_ordered, 1.2345);
});

test("draft creation commits all supplier groups and request links with one RPC", async () => {
  const h = harness({ requests: [{ id: requestId, workspace_id: workspaceId, status: "na_cekanju", ingredient_id: ingredientId, qty: 3 }] });
  const result = await h.createPurchaseOrderDraft({ workspaceId, sourceAlerts: false, sourceTrebovanje: true, ingredientIds: [ingredientId], requestIds: [requestId] });
  assert.deepEqual(result, { data: { orderIds: [orderId], count: 1 } });
  assert.equal(h.writes.length, 0);
  const transactions = h.rpcCalls.filter((call) => call.name === "create_purchase_order_drafts");
  assert.equal(transactions.length, 1);
  assert.deepEqual(transactions[0].args.p_request_ids, [requestId]);
  assert.deepEqual(transactions[0].args.p_lines, [{ ingredient_id: ingredientId, qty_ordered: 3 }]);
});

test("explicit ingredients are filtered in the database rather than lost behind the first 500", async () => {
  const fillers = Array.from({ length: 600 }, (_, index) => ({ ...ingredient, id: `other-${index}` }));
  const h = harness({ ingredients: [...fillers, ingredient] });
  const result = await h.createPurchaseOrderDraft({ workspaceId, ingredientIds: [ingredientId] });
  assert.equal(result.data?.count, 1);
  const read = h.reads.find((query) => query.table === "ingredients");
  assert.deepEqual(read.ids, [["id", [ingredientId]]]);
});

test("stock sources are scoped to the workspace and candidate ingredient IDs", async () => {
  const h = harness();
  await h.createPurchaseOrderDraft({ workspaceId, sourceTrebovanje: true, ingredientIds: [ingredientId] });
  const read = h.reads.find((query) => query.table === "stock_levels");
  assert.ok(read.filters.some(([key, value]) => key === "workspace_id" && value === workspaceId));
  assert.deepEqual(read.ids, [["ingredient_id", [ingredientId]]]);
});

test("missing selected requests reject creation before any mutation", async () => {
  const h = harness();
  const result = await h.createPurchaseOrderDraft({ workspaceId, sourceTrebovanje: true, requestIds: [requestId] });
  assert.equal(result.error?.code, "VALIDATION_ERROR");
  assert.equal(h.rpcCalls.some((call) => call.name === "create_purchase_order_drafts"), false);
  assert.equal(h.writes.length, 0);
});
