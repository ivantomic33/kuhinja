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
  supplierName?: string | null;
};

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
