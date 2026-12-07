import type { IngredientUnit } from "@/lib/supabase/database.types";

/** Mesto u skladištu (stock_levels.storage_location, §6.1). */
export const STORAGE_LOCATIONS = ["frizider", "magacin", "zamrzivac"] as const;
export type StorageLocation = (typeof STORAGE_LOCATIONS)[number];

export function toStorageLocation(value: unknown): StorageLocation | null {
  return typeof value === "string" && (STORAGE_LOCATIONS as readonly string[]).includes(value)
    ? (value as StorageLocation)
    : null;
}

export type StockMoveType = "dopuna" | "prodaja" | "otpis" | "korekcija";

export type StockStatus = "nestalo" | "nisko" | "ok" | "bez";

export type WriteOffReason =
  | "pokvareno"
  | "prosuto"
  | "hrana-osoblja"
  | "ostalo";

export type StockRow = {
  id: string;
  venueId: string;
  ingredientId: string;
  name: string;
  unit: IngredientUnit;
  qty: number;
  min: number;
  price: number;
  usedToday: number;
  usedOn: string;
  hasLevel: boolean;
  /** Null = not assigned (shown under "Sve" only). */
  location?: StorageLocation | null;
  /** Split of qty by place (stock_level_locations); sums to qty. */
  places?: StockPlace[];
  supplierName?: string | null;
};

export type StockPlace = { location: StorageLocation | null; qty: number };

const PLACE_ORDER: Array<StorageLocation | null> = ["frizider", null, "magacin", "zamrzivac"];

export function toStockPlaces(rows: Array<{ location: string | null; qty: number | string }> | null | undefined): StockPlace[] {
  return (rows ?? [])
    .map((row) => ({ location: toStorageLocation(row.location), qty: Number(row.qty) || 0 }))
    .filter((place) => place.qty !== 0)
    .sort((a, b) => PLACE_ORDER.indexOf(a.location) - PLACE_ORDER.indexOf(b.location));
}

/** Row is (at least partly) stored at `loc`. */
export function isAtLocation(row: StockRow, loc: StorageLocation): boolean {
  return row.location === loc || (row.places ?? []).some((place) => place.location === loc);
}

export type StockMove = {
  id: string;
  venueId: string;
  ingredientId: string;
  type: StockMoveType;
  qtyDelta: number;
  unitCost: number | null;
  reason: string | null;
  note: string | null;
  saleId: string | null;
  userId: string | null;
  undone: boolean;
  createdAt: string;
  ingredientName?: string;
};

export type RecipeForSale = {
  id: string;
  name: string;
  portions: number;
  sellingPrice: number;
  items: Array<{
    ingredientId: string;
    name: string;
    unit: IngredientUnit;
    quantity: number;
    price: number;
    wastePercent: number;
  }>;
};

export type SaleDeductionLine = {
  ingredientId: string;
  name: string;
  unit: IngredientUnit;
  qty: number;
  before: number;
  after: number;
  unitCost: number;
};

export type BuyListItem = {
  ingredientId: string;
  name: string;
  unit: IngredientUnit;
  qty: number;
  min: number;
  need: number;
};
