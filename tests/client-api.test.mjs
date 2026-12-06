import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const loadTs = require("./helpers/load-ts.cjs");
const React = require("react");
const settle = () => new Promise((resolve) => setImmediate(resolve));

function hooks() {
  const values = [];
  let cursor = 0;
  let effects = [];
  return {
    react: {
      ...React,
      useState(initial) {
        const index = cursor++;
        if (!(index in values)) values[index] = typeof initial === "function" ? initial() : initial;
        return [values[index], (next) => { values[index] = typeof next === "function" ? next(values[index]) : next; }];
      },
      useRef(initial) {
        const index = cursor++;
        if (!(index in values)) values[index] = { current: initial };
        return values[index];
      },
      useCallback: (fn) => fn,
      useMemo: (fn) => fn(),
      useEffect: (fn) => effects.push(fn),
    },
    render(fn) { cursor = 0; effects = []; return fn(); },
    effects: () => effects,
  };
}

function nodes(tree) {
  if (!tree || typeof tree !== "object") return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(tree.props?.header), ...nodes(tree.props?.children)];
}

const visualModules = [
  "ui/PageHeader", "ui/PrimaryButton", "ui/ConfirmSheet", "ui/Tooltip", "ui/BentoCard",
  "ui/DropdownMenu", "pos-import/PosImportAside", "pos-import/PosImportDropzone",
  "pos-import/PosImportReviewStep", "pos-import/PosImportStepper", "allergens/AllergenNotice",
  "allergens/AllergenUpgradePlaceholder",
];
const visuals = Object.fromEntries(visualModules.map((name) => [
  `@/components/${name}`,
  new Proxy({}, { get: (_, key) => key === "__esModule" ? false : String(key) }),
]));

function posHarness({ response, mappings = [] } = {}) {
  const h = hooks();
  let historyLoads = 0;
  const module = loadTs("components/pos-import/PosImportWorkspace.tsx", {
    ...visuals,
    react: h.react,
    "@/components/ui/Toast": { useToast: () => ({ toast() {} }) },
    "@/lib/pos-import/actions": {
      listPosImports: async () => { historyLoads++; return { data: [] }; },
      listPosMappings: async () => ({ data: mappings }),
    },
  });
  const props = {
    workspaceId: "workspace", venueId: "venue", locked: false, initialRecent: [],
    recipes: [{ id: "recipe", name: "Soup", items: [], portions: 1 }], stockRows: [],
  };
  const requests = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, options) => {
    requests.push(options.body);
    return Response.json(response ?? {
      fileName: "pos.csv", sha256: "a".repeat(64),
      rows: [{ name: "POS 17", quantity: 1, amount: null, sourceRows: 1 }],
      totals: { rowCount: 1, quantity: 1, amount: null, skippedRows: 0 },
    });
  };
  return {
    ...h, requests, historyLoads: () => historyLoads,
    render: () => h.render(() => module.PosImportWorkspace(props)),
    restore: () => { globalThis.fetch = originalFetch; },
  };
}

test("changing POS format submits the newly selected mode", async () => {
  const h = posHarness();
  try {
    let tree = h.render();
    nodes(tree).find((node) => node.type === "PosImportDropzone").props.onFile(new File(["data"], "pos.csv"));
    await settle();
    tree = h.render();
    nodes(tree).find((node) => node.type === "select").props.onChange({ target: { value: "columns" } });
    await settle();
    assert.equal(h.requests.at(-1).get("format"), "columns");
  } finally { h.restore(); }
});

test("POS matching applies saved venue mappings", async () => {
  const h = posHarness({ mappings: [{ posNameNorm: "pos 17", action: "recipe", recipeId: "recipe" }] });
  try {
    let tree = h.render();
    nodes(tree).find((node) => node.type === "PosImportDropzone").props.onFile(new File(["data"], "pos.csv"));
    await settle();
    tree = h.render();
    nodes(tree).find((node) => node.type === "PrimaryButton" && node.props.disabled === false).props.onClick();
    tree = h.render();
    const step = nodes(tree).find((node) => typeof node.type === "function" && node.type.name === "PosImportMatchStep");
    assert.equal(step.props.rows[0].recipeId, "recipe");
    assert.equal(step.props.rows[0].manual, true);
  } finally { h.restore(); }
});

test("malformed POS success data shows an error and cannot proceed", async () => {
  const h = posHarness({ response: { rows: [] } });
  try {
    let tree = h.render();
    nodes(tree).find((node) => node.type === "PosImportDropzone").props.onFile(new File(["data"], "pos.csv"));
    await settle();
    tree = h.render();
    assert.ok(nodes(tree).find((node) => node.type === "PosImportDropzone").props.error);
    assert.equal(nodes(tree).find((node) => node.type === "PrimaryButton" && node.props.leftIcon).props.disabled, true);
  } finally { h.restore(); }
});

test("POS import keeps server history without an identical mount request", async () => {
  const h = posHarness();
  try {
    h.render();
    for (const effect of h.effects()) effect();
    await settle();
    assert.equal(h.historyLoads(), 0);
  } finally { h.restore(); }
});

test("manually selected POS recipes are remembered", () => {
  const h = hooks();
  const { PosImportMatchStep } = loadTs("components/pos-import/PosImportMatchStep.tsx", { ...visuals, react: h.react });
  let changed;
  const tree = h.render(() => PosImportMatchStep({
    saleDateLabel: "today", recipes: [{ id: "recipe", name: "Soup" }],
    rows: [{ key: "POS 17", name: "POS 17", quantity: 1, amount: null, score: 0, band: "low", recipeId: null, suggestedRecipeId: null, skipped: false, manual: false, remember: false }],
    onChange: (rows) => { changed = rows; },
  }));
  nodes(tree).find((node) => node.type === "select").props.onChange({ target: { value: "recipe" } });
  assert.equal(changed[0].remember, true);
});

test("explicitly skipped POS rows are remembered", () => {
  const h = hooks();
  const { PosImportMatchStep } = loadTs("components/pos-import/PosImportMatchStep.tsx", { ...visuals, react: h.react });
  let changed;
  const tree = h.render(() => PosImportMatchStep({
    saleDateLabel: "today", recipes: [],
    rows: [{ key: "POS 17", name: "POS 17", quantity: 1, amount: null, score: 0, band: "low", recipeId: null, suggestedRecipeId: null, skipped: false, manual: false, remember: false }],
    onChange: (rows) => { changed = rows; },
  }));
  nodes(tree).find((node) => node.type === "button" && node.props.className.includes("hover:bg-surface-2")).props.onClick();
  assert.equal(changed[0].skipped, true);
  assert.equal(changed[0].remember, true);
});

for (const [file, name, idProp, cacheName] of [
  ["components/create/DeleteIngredientButton.tsx", "DeleteIngredientButton", "ingredientId", "removeCachedIngredient"],
  ["components/create/DeleteTemplateButton.tsx", "DeleteTemplateButton", "templateId", "removeCachedTemplate"],
  ["components/recipes/DeleteRecipeButton.tsx", "DeleteRecipeButton", "recipeId", "removeCachedRecipe"],
]) {
  for (const deleted of [false, true]) test(`${name}: ${deleted ? "confirmed deletion clears loading" : "zero affected rows preserve cache and show error"}`, async () => {
    const h = hooks();
    let removed = 0;
    let notified = 0;
    const query = {
      delete() { return this; }, eq() { return this; }, select() { return this; },
      maybeSingle: async () => ({ data: deleted ? { id: "record" } : null, error: null }),
      then(resolve) { return Promise.resolve({ data: null, error: null }).then(resolve); },
    };
    const module = loadTs(file, {
      ...visuals, react: h.react,
      "next/navigation": { useRouter: () => ({ refresh() {}, replace() {} }) },
      "@/lib/hooks/useOnline": { useOnline: () => true },
      "@/components/ui/Toast": { useToast: () => ({ toast() {} }) },
      "@/lib/offline/cache": { [cacheName]: async () => { removed++; } },
      "@/lib/supabase/client": { createClient: () => ({ from: () => query }) },
    });
    const render = () => h.render(() => module[name]({ [idProp]: "record", onDeleted: () => { notified++; } }));
    nodes(render()).find((node) => node.type === "ConfirmSheet").props.onConfirm();
    await settle();
    const sheet = nodes(render()).find((node) => node.type === "ConfirmSheet");
    assert.equal(removed, deleted ? 1 : 0);
    assert.equal(notified, deleted ? 1 : 0);
    assert.equal(sheet.props.loading, false);
    if (!deleted) assert.ok(sheet.props.error);
  });
}

test("allergen export failures are visible to the user", async () => {
  const h = hooks();
  const messages = [];
  const { RecipeAllergenMatrix } = loadTs("components/allergens/RecipeAllergenMatrix.tsx", {
    ...visuals, react: h.react,
    "@tanstack/react-query": {
      useQuery: () => ({ data: { ingredients: [], cells: [], totals: [] } }),
      useQueryClient: () => ({}),
    },
    "@/components/ui/Toast": { useToast: () => ({ toast: (...args) => messages.push(args) }) },
    "@/lib/allergens/actions": {},
  });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ error: { message: "Export unavailable" } }, { status: 503 });
  try {
    const tree = h.render(() => RecipeAllergenMatrix({ recipeId: "recipe" }));
    nodes(tree).find((node) => node.type === "PrimaryButton").props.onClick();
    await settle();
    assert.deepEqual(messages, [["Export unavailable", "danger"]]);
  } finally { globalThis.fetch = originalFetch; }
});

test("payment polling refreshes the server page without a second reconciliation request", async () => {
  const h = hooks();
  let refreshed = 0;
  let fetched = 0;
  let timer;
  const originalWindow = globalThis.window;
  const originalFetch = globalThis.fetch;
  globalThis.window = { setTimeout: (fn) => { timer = fn; return 1; }, clearTimeout() {} };
  globalThis.fetch = async () => { fetched++; return Response.json({}); };
  try {
    const { PaymentConfirmation } = loadTs("app/premium/success/payment-confirmation.tsx", {
      ...visuals, react: h.react,
      "next/navigation": { useRouter: () => ({ refresh: () => { refreshed++; } }) },
      "./payment-confirmation.module.css": {},
    });
    h.render(() => PaymentConfirmation({ confirmed: null }));
    for (const effect of h.effects()) effect();
    await timer();
    assert.equal(refreshed, 1);
    assert.equal(fetched, 0);
  } finally { globalThis.fetch = originalFetch; globalThis.window = originalWindow; }
});
