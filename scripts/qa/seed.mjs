import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { LEGAL_VERSIONS, REQUIRED_CONSENT_DOCUMENTS } from "../../lib/legal/versions.ts";

const ingredientsCatalog = [
  ["Brašno", "kg", 90], ["Krompir", "kg", 110], ["Pileći file", "kg", 680],
  ["Paprika", "kg", 260], ["Pirinač", "kg", 230], ["Crni luk", "kg", 95],
  ["Maslinovo ulje", "l", 1300], ["Mleko", "l", 150], ["Jaja", "kom", 25],
  ["Sir", "kg", 750], ["Paradajz", "kg", 180], ["Pavlaka", "l", 300],
  ["Pečurke", "kg", 420], ["Testenina", "kg", 210], ["Limun", "kg", 290],
  ["Pasulj", "kg", 380], ["Kakao", "kg", 950], ["Šećer", "kg", 115],
  ["Puter", "kg", 980], ["Jabuke", "kg", 140],
];
const menu = ["Ručak kuće", "Dnevna čorba", "Rižoto", "Povrtni tanjir", "Testenina", "Salata", "Obrok iz rerne", "Dezert kuće"];
const locations = ["magacin", "frizider", "zamrzivac"];
const isLocal = (url) => ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);

export async function seed() {
  const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? "http://127.0.0.1:54321");
  const databaseUrl = new URL(process.env.SUPABASE_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres");
  if (isLocal(url) !== isLocal(databaseUrl)) throw new Error("Supabase API i baza moraju biti iz istog okruženja.");
  if (!isLocal(url) && (url.protocol !== "https:" || !process.argv.includes("--staging") || !process.env.SUPABASE_DB_URL)) {
    throw new Error("Koristi lokalni Supabase ili prosledi --staging za HTTPS test projekat.");
  }
  if (!["postgresql:", "postgres:"].includes(databaseUrl.protocol)) throw new Error("SUPABASE_DB_URL mora biti PostgreSQL URL.");
  const databasePassword = databaseUrl.searchParams.get("password") ?? decodeURIComponent(databaseUrl.password);
  databaseUrl.password = "";
  databaseUrl.searchParams.delete("password");
  if (!isLocal(databaseUrl) && !["require", "verify-ca", "verify-full"].includes(databaseUrl.searchParams.get("sslmode"))) {
    databaseUrl.searchParams.set("sslmode", "require");
  }
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) throw new Error("Nedostaje SUPABASE_SERVICE_ROLE_KEY za ciljni Supabase.");
  const db = createClient(url.origin, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  function sql(input) {
    try {
      execFileSync("psql", ["-qXw", "-d", databaseUrl.href, "-v", "ON_ERROR_STOP=1"], {
        input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"],
        env: {
          ...process.env,
          ...(databasePassword ? { PGPASSWORD: databasePassword } : {}),
          PGCLIENTENCODING: "UTF8",
          PGCONNECT_TIMEOUT: "10",
        },
      });
    } catch (error) {
      const detail = error.code === "ENOENT" ? "psql nije dostupan u PATH." : error.stderr?.trim() || error.message;
      throw new Error(detail);
    }
  }
  sql("select id from public.manual_entitlements limit 0;\n");

  const password = `QA-${randomBytes(18).toString("base64url")}!`;
  const email = `qa-${randomUUID()}@treuplate.test`;
  const { data: auth, error: authError } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: "QA vlasnik",
      venue_name: "QA kuhinja",
    },
  });
  if (authError) throw new Error(`Nalog: ${authError.message}`);
  const ownerId = auth.user.id;
  try {
    const { data: venue, error: venueError } = await db.from("venues")
      .select("id, workspace_id").eq("owner_id", ownerId).single();
    if (venueError) throw new Error(`QA lokal: ${venueError.message}`);
    const counts = populate(sql, ownerId, venue);
    return { email, password, ownerId, venueId: venue.id, workspaceId: venue.workspace_id, counts };
  } catch (error) {
    throw new Error(`${error.message}\nQA nalog je napravljen. Email je ${email}, ID je ${ownerId}.`);
  }
}

function populate(sql, ownerId, venue) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (![ownerId, venue.id, venue.workspace_id].every((value) => uuid.test(value))) {
    throw new Error("QA lokal nema ispravne identifikatore. Proveri migracije.");
  }
  const workspace = { workspace_id: venue.workspace_id };
  const scope = { ...workspace, venue_id: venue.id };
  const now = new Date();
  const daysAgo = (days) => new Date(now.getTime() - days * 86_400_000).toISOString();
  const localDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Belgrade" });
  const today = localDate.format(now);

  const statements = [];
  const counts = {};
  function insert(table, rows) {
    const columns = Object.keys(rows[0]).join(", ");
    const payload = Buffer.from(JSON.stringify(rows)).toString("hex");
    statements.push(`insert into public.${table} (${columns}) select ${columns}
      from jsonb_populate_recordset(null::public.${table}, convert_from(decode('${payload}', 'hex'), 'UTF8')::jsonb);`);
    counts[table] = rows.length;
  }

  insert("manual_entitlements", [{ user_id: ownerId, plan: "business", reason: "QA seed" }]);
  insert("legal_consents", REQUIRED_CONSENT_DOCUMENTS.map((document) => ({
    user_id: ownerId, document, version: LEGAL_VERSIONS[document].version,
  })));

  const suppliers = ["Pijaca", "Sveža dostava", "Veleprodaja"].map((name) => ({
    ...workspace, id: randomUUID(), name,
  }));
  insert("suppliers", suppliers);

  const ingredients = Array.from({ length: 500 }, (_, i) => {
    const [name, unit, basePrice] = ingredientsCatalog[i % ingredientsCatalog.length];
    const variant = Math.floor(i / ingredientsCatalog.length) + 1;
    return {
      ...scope,
      id: randomUUID(),
      name: `${name} ${String(variant).padStart(2, "0")}`,
      unit,
      price: basePrice + variant,
      waste_percent: i % 12,
      supplier_id: suppliers[i % suppliers.length].id,
      par_level: 5,
      current_stock: i % 10 === 0 ? 0 : i % 31,
      pack_size: 1,
    };
  });
  insert("ingredients", ingredients);
  insert("ingredient_price_history", ingredients.slice(0, 50).map((row, i) => ({
    ...workspace, ingredient_id: row.id, price: row.price - 5, recorded_at: daysAgo(7 + i % 3),
  })));

  const recipes = Array.from({ length: 100 }, (_, i) => ({
    ...scope,
    id: randomUUID(),
    name: `${menu[i % menu.length]} #${String(i + 1).padStart(3, "0")}`,
    description: "Pripremi namirnice, termički obradi po potrebi i podeli na porcije.",
    portions: 4 + i % 5,
    selling_price: 350 + 15 * i,
  }));
  insert("recipes", recipes);
  insert("recipe_items", recipes.flatMap((recipe, i) =>
    ingredients.slice(i * 5, i * 5 + 5).map((row, j) => ({
      ...workspace, recipe_id: recipe.id, ingredient_id: row.id,
      quantity: row.unit === "kom" ? j + 1 : (j + 1) * 0.25,
    })),
  ));

  insert("stock_levels", ingredients.map((row, i) => ({
    ...scope, ingredient_id: row.id, qty: row.current_stock, min_qty: row.par_level,
    storage_location: locations[i % locations.length],
  })));
  insert("stock_moves", ingredients.filter((row) => row.current_stock > 0).map((row) => ({
    ...scope, ingredient_id: row.id, type: "dopuna", qty_delta: row.current_stock,
    unit_cost: row.price, user_id: ownerId, note: "Početno QA stanje",
  })));
  insert("stock_requests", ingredients.filter((row) => row.current_stock === 0).slice(0, 8).map((row, i) => ({
    ...scope, ingredient_id: row.id, qty: i + 2, unit: row.unit,
    needed_by: i % 2 === 0 ? "danas_do_15" : "sutra_ujutru", requested_by: ownerId,
  })));

  const orders = ["nacrt", "poslato", "primljeno"].map((status, i) => ({
    ...workspace, id: randomUUID(), supplier_id: suppliers[i].id,
    number: i + 1, status, created_by: ownerId, created_at: daysAgo(i + 1),
    sent_at: i > 0 ? daysAgo(i) : null, received_at: i === 2 ? daysAgo(1) : null,
  }));
  insert("order_counters", [{ ...workspace, last_number: orders.length }]);
  insert("purchase_orders", orders);
  insert("purchase_order_items", orders.flatMap((order) => ingredients
    .filter((row) => row.supplier_id === order.supplier_id).slice(0, 4).map((row) => ({
      purchase_order_id: order.id, ingredient_id: row.id, ingredient_name_snapshot: row.name,
      unit: row.unit, qty_ordered: 10,
      qty_received: order.status === "primljeno" ? 10 : null,
      unit_price_received: order.status === "primljeno" ? row.price : null,
    }))));

  const templates = [
    ["Otvaranje", "Proveri temperaturu frižidera", "Pripremi radne stanice"],
    ["Priprema smene", "Proveri stanje namirnica", "Pripremi dnevni meni"],
    ["Zatvaranje", "Očisti radne površine", "Evidentiraj otpad"],
  ].map(([name, ...labels]) => ({
    ...scope, id: randomUUID(), name,
    items: labels.map((label) => ({ id: randomUUID(), label, minutes: 5 })),
  }));
  insert("checklist_templates", templates);
  insert("checklist_runs", templates.slice(0, 2).map((template, i) => ({
    ...scope, template_id: template.id, user_id: ownerId,
    status: i === 0 ? "completed" : "active",
    checked_item_ids: template.items.slice(0, i === 0 ? 2 : 1).map((item) => item.id),
    started_at: i === 0 ? daysAgo(1) : now.toISOString(),
    completed_at: i === 0 ? daysAgo(1) : null,
  })));

  const location = { ...workspace, id: randomUUID(), owner_id: ownerId, name: "QA kuhinja", is_default: true };
  const employees = ["Ana", "Milan", "Jelena", "Nikola", "Iva", "Marko"].map((name, i) => ({
    ...workspace, id: randomUUID(), location_id: location.id,
    full_name: `${name} QA`, role: i === 0 ? "Šef kuhinje" : "Kuvar", hourly_rate_rsd: 500 + 50 * i,
  }));
  insert("schedule_locations", [location]);
  insert("schedule_employees", employees);
  const monday = new Date(`${today}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  insert("schedule_assignments", employees.flatMap((employee, i) =>
    Array.from({ length: 7 }, (_, day) => ({
      ...workspace, location_id: location.id, employee_id: employee.id,
      date: new Date(monday.getTime() + day * 86_400_000).toISOString().slice(0, 10),
      code: ["J", "P", "N", "O"][(i + day) % 4],
    })),
  ));

  insert("pos_item_mappings", recipes.slice(0, 12).map((recipe, i) => ({
    ...scope, pos_name: `QA jelo ${i + 1}`, pos_name_norm: `qa jelo ${i + 1}`,
    action: "recipe", recipe_id: recipe.id,
  })));
  insert("recipe_sales", recipes.slice(0, 30).map((recipe, i) => ({
    ...scope, recipe_id: recipe.id, sale_id: randomUUID(), sale_date: localDate.format(new Date(daysAgo(i % 7))),
    portions: i + 2, price: recipe.selling_price,
  })));
  insert("waste_entries", ingredients.slice(0, 24).map((row, i) => ({
    ...workspace, ingredient_id: row.id, quantity: row.unit === "kom" ? 2 : 0.5,
    reason: ["istek", "pokvareno", "ostatak"][i % 3], created_by: ownerId, created_at: daysAgo(i % 7),
  })));

  sql(`begin;
    do $$ begin
      if not exists (select 1 from public.venues where id = '${venue.id}'
        and workspace_id = '${venue.workspace_id}' and owner_id = '${ownerId}') then
        raise exception 'QA lokal nije pronađen u PostgreSQL bazi. Proveri SUPABASE_DB_URL.';
      end if;
    end $$;
    ${statements.join("\n")}
    commit;\n`);

  return counts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(await seed(), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
