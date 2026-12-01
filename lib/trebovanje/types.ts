/** Trebovanje (§6.2, §9.7): shared types and enums (client + server safe). */
export const NEEDED_BY = ["sutra_ujutru", "danas_do_15", "za_vikend"] as const;
export type NeededBy = (typeof NEEDED_BY)[number];

export const REQUEST_STATUSES = ["na_cekanju", "naruceno", "primljeno", "odbijeno"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export type ShoppingSource = "nestalo" | "nisko" | "zahtev";

export type ShoppingRow = {
  ingredientId: string;
  name: string;
  unit: string;
  supplierId: string | null;
  onHand: number | null;
  min: number | null;
  price: number;
  /** Suggested quantity: max(automatic need, summed requests) (D16). */
  qty: number;
  sources: ShoppingSource[];
  urgent: boolean;
  requestIds: string[];
  /** "Automatski" is rendered by the UI when `automatic` is true. */
  automatic: boolean;
  requesterNames: string[];
  fromCook: boolean;
  reasons: string[];
};

export type ShoppingGroup = {
  supplierId: string | null;
  supplierName: string | null;
  rows: ShoppingRow[];
};

export type CookRequestRow = {
  id: string;
  ingredientName: string;
  qty: number;
  unit: string;
  neededBy: NeededBy;
  reason: string | null;
  status: RequestStatus;
  createdAt: string;
  purchaseOrderNumber: string | null;
};

export type CookShortageRow = {
  ingredientId: string;
  name: string;
  unit: string;
  /** Quantity on the list: open need (min − on hand) or summed requests. */
  qty: number;
  status: "nestalo" | "nisko" | "zahtev";
};

export type CookIngredientOption = { id: string; name: string; unit: string };
