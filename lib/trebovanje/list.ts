/**
 * Trebovanje shopping list (§9.7), pure so it can be unit tested.
 * Automatic rows: stock below minimum or out. Request rows: pending
 * stock_requests. One row per ingredient (D16), grouped by supplier (D28).
 */
import { ceilToPack, trebovanjeGap } from "@/lib/purchase-orders/qty";
import type { ShoppingGroup, ShoppingRow, ShoppingSource } from "./types";

export type ListLevel = {
  ingredientId: string;
  qty: number;
  min: number;
  usedToday: number;
  usedOn: string;
};

export type ListIngredient = {
  id: string;
  name: string;
  unit: string;
  price: number;
  supplierId: string | null;
  packSize: number | null;
};

export type ListRequest = {
  id: string;
  ingredientId: string;
  qty: number;
  reason: string | null;
  requestedBy: string;
};

export type ListMember = { userId: string; firstName: string; role: string };

export function firstName(fullName: string | null | undefined): string {
  const name = (fullName ?? "").trim();
  return name ? name.split(/\s+/)[0] : "";
}

function remainingShifts(level: ListLevel, today: string): number {
  const used = level.usedOn === today ? level.usedToday : 0;
  return used > 0 ? level.qty / used : Infinity;
}

export function buildShoppingList(input: {
  levels: ListLevel[];
  ingredients: ListIngredient[];
  requests: ListRequest[];
  members: ListMember[];
  today: string;
}): ShoppingRow[] {
  const byId = new Map(input.ingredients.map((ing) => [ing.id, ing]));
  const members = new Map(input.members.map((m) => [m.userId, m]));
  const levels = new Map(input.levels.map((level) => [level.ingredientId, level]));
  const rows = new Map<string, ShoppingRow>();

  function base(ing: ListIngredient): ShoppingRow {
    const level = levels.get(ing.id);
    return {
      ingredientId: ing.id,
      name: ing.name,
      unit: ing.unit,
      supplierId: ing.supplierId,
      onHand: level ? level.qty : null,
      min: level ? level.min : null,
      price: ing.price,
      qty: 0,
      sources: [],
      urgent: false,
      requestIds: [],
      automatic: false,
      requesterNames: [],
      fromCook: false,
      reasons: [],
    };
  }

  for (const level of input.levels) {
    const ing = byId.get(level.ingredientId);
    if (!ing) continue;
    const out = level.qty <= 0;
    const low = level.min > 0 && level.qty < level.min;
    if (!out && !low) continue;
    const row = base(ing);
    const source: ShoppingSource = out ? "nestalo" : "nisko";
    row.sources.push(source);
    row.automatic = true;
    row.urgent = out || remainingShifts(level, input.today) < 1;
    const need = trebovanjeGap(level.qty, level.min);
    row.qty = ceilToPack(need > 0 ? need : 0, ing.packSize);
    rows.set(ing.id, row);
  }

  const requested = new Map<string, number>();
  for (const req of input.requests) {
    const ing = byId.get(req.ingredientId);
    if (!ing) continue;
    const row = rows.get(ing.id) ?? base(ing);
    if (!row.sources.includes("zahtev")) row.sources.push("zahtev");
    row.requestIds.push(req.id);
    requested.set(ing.id, (requested.get(ing.id) ?? 0) + req.qty);
    const member = members.get(req.requestedBy);
    const name = member?.firstName ?? "";
    if (name && !row.requesterNames.includes(name)) row.requesterNames.push(name);
    if (member?.role === "cook") row.fromCook = true;
    if (req.reason) row.reasons.push(req.reason);
    rows.set(ing.id, row);
  }
  for (const [ingredientId, sum] of requested) {
    const row = rows.get(ingredientId)!;
    row.qty = Math.max(row.qty, Math.round(sum * 1000) / 1000);
  }

  return [...rows.values()].sort(
    (a, b) => Number(b.urgent) - Number(a.urgent) || a.name.localeCompare(b.name, "sr"),
  );
}

export function groupShoppingRows(
  rows: ShoppingRow[],
  supplierNames: Map<string, string>,
): ShoppingGroup[] {
  const groups = new Map<string | null, ShoppingGroup>();
  for (const row of rows) {
    const known = row.supplierId && supplierNames.has(row.supplierId) ? row.supplierId : null;
    const group = groups.get(known) ?? {
      supplierId: known,
      supplierName: known ? supplierNames.get(known)! : null,
      rows: [],
    };
    group.rows.push(row);
    groups.set(known, group);
  }
  // Named suppliers alphabetically, "Bez dobavljača" last.
  return [...groups.values()].sort((a, b) => {
    if (!a.supplierName) return 1;
    if (!b.supplierName) return -1;
    return a.supplierName.localeCompare(b.supplierName, "sr");
  });
}

export function rowEstimate(row: Pick<ShoppingRow, "price">, qty: number): number {
  return Math.round(Math.max(0, qty) * Math.max(0, row.price) * 100) / 100;
}

/** Badge count for the nav: rows on the list (automatic ∪ requested). */
export function shoppingCount(levels: Array<{ ingredientId: string; qty: number; min: number }>, requestIngredientIds: string[]): number {
  const ids = new Set<string>();
  for (const level of levels) {
    if (level.qty <= 0 || (level.min > 0 && level.qty < level.min)) ids.add(level.ingredientId);
  }
  for (const id of requestIngredientIds) ids.add(id);
  return ids.size;
}
