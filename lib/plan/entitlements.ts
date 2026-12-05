/**
 * Plan entitlements — single source of truth for limits and feature gates.
 * Aligns with Premium compare table / pricing design.
 */

import { normalizeBillingPlan, type PlanKey } from "@/supabase/functions/_shared/entitlements";

export type PlanId = PlanKey;

export const FREE_MAX_MEMBERS = 1;
export const PRO_MAX_MEMBERS = 10;
export const BUSINESS_MAX_MEMBERS = 25;
const MEMBER_LIMITS: Record<PlanId, number> = {
  free: FREE_MAX_MEMBERS,
  pro: PRO_MAX_MEMBERS,
  business: BUSINESS_MAX_MEMBERS,
};

export type BillingPeriod = "monthly" | "yearly";

export type DbPlanValue = string | null | undefined;

/** List prices (RSD) by billing period. */
export const TRIAL_DAYS_PRO = 14;

/** Free hard caps (also mirrored by DB triggers). */
export const FREE_MAX_RECIPES = 10;
export const FREE_MAX_INGREDIENTS = 25;
export const FREE_MAX_TEMPLATES = 1;
export const FREE_MAX_PARALLEL_TIMERS = 2;
/** Free: stock_levels rows (stavke na stanju / trebovanje). */
export const FREE_MAX_STOCK_ITEMS = 15;

const UNLIMITED = Number.POSITIVE_INFINITY;

export type PlanEntitlements = {
  planId: PlanId;
  maxRecipes: number;
  maxIngredients: number;
  maxShiftTemplates: number;
  maxTimers: number;
  maxLocations: number;
  maxMembers: number;
  allergens: boolean;
  posImport: boolean;
  accountingNorms: boolean;
  /** Cap on stock_levels rows (stavke sa stanjem). */
  maxStockItems: number;
  multiUser: boolean;
  roles: boolean;
  foodCostCalculator: boolean;
  priceHistory: boolean;
  /** Pro+: restock-driven food cost over-target alerts + dashboard widget. */
  foodCostAlarm: boolean;
  /** Pro+: low-stock alerts and PO drafts from alerts. */
  stockAlerts: boolean;
  /** Pro+: purchase orders from trebovanje source. */
  purchaseOrders: boolean;
  foodCostVariance: boolean;
  basicReports: boolean;
  prepListPdf: boolean;
  pdfExcelReports: boolean;
  offlineCachedRecipes: boolean;
  trialEligible: boolean;
  /** Stanje + prodaja (row cap = maxStockItems). */
  stockTracking: boolean;
  /** Pro+: otpis / kalo. */
  stockWriteOff: boolean;
  /** Pro+: nabavna cena na dopuni (osnovna dopuna je na svim planovima). */
  stockRestock: boolean;
  /** Pro+: inventura. */
  stockInventory: boolean;
  /** Business: userId audit on stock moves. */
  stockMoveAudit: boolean;
  /** Pro+: waste log capture + report widget. */
  wasteLog: boolean;
  /** All plans: Jutarnji brief at the top of Tabla (owner + manager). */
  dailyBrief: boolean;
  /** Pro+: Google reviews sync + alert on a new 1–3★ review. */
  reviewAlerts: boolean;
  /** Pro+: waste CSV export. */
  wasteExportCsv: boolean;
  /** Pro+: waste PDF + XLSX export. */
  wasteExportPdfXlsx: boolean;
  /** Pro+: HACCP log (temperatures, cleaning) and inspection PDF. */
  haccp: boolean;
  /** Pro+: Raspored grid (mirrors schedule_load plan_rank >= 1). */
  scheduling: boolean;
  /** Pro+: Raspored warnings, labour cost, labour share (schedule_load plan_rank >= 2). */
  scheduleInsights: boolean;
  /** Business: employees see own shifts and send requests (schedule_load plan_rank >= 3). */
  scheduleRequests: boolean;
  /** Pro+: Stolovi — floor plan editor and table reservations. */
  tableReservations: boolean;
};

/** Plans from lowest to highest. */
export const PLAN_IDS: readonly PlanId[] = ["free", "pro", "business"];

/** Boolean feature flags of PlanEntitlements (for lock chips). */
export type EntitlementFlag = {
  [K in keyof PlanEntitlements]: PlanEntitlements[K] extends boolean ? K : never;
}[keyof PlanEntitlements];

const RANK: Record<PlanId, number> = {
  free: 0,
  pro: 1,
  business: 2,
};

/**
 * Map DB / legacy values onto PlanId.
 * Old single “Premium” flag (`premium` | `pro`) → `pro`.
 */
export function normalizePlanId(value: DbPlanValue): PlanId {
  return normalizeBillingPlan(value === "premium" ? "pro" : value) ?? "free";
}

export function planRank(plan: PlanId): number {
  return RANK[plan] ?? 0;
}

export function hasMinPlan(plan: PlanId, min: PlanId): boolean {
  return planRank(plan) >= planRank(min);
}

export function getEntitlements(plan: PlanId): PlanEntitlements {
  const paid = plan !== "free";
  const proPlus = hasMinPlan(plan, "pro");
  const business = plan === "business";

  return {
    planId: plan,
    maxRecipes: paid ? UNLIMITED : FREE_MAX_RECIPES,
    maxIngredients: paid ? UNLIMITED : FREE_MAX_INGREDIENTS,
    maxShiftTemplates: proPlus ? UNLIMITED : FREE_MAX_TEMPLATES,
    maxTimers: proPlus ? UNLIMITED : FREE_MAX_PARALLEL_TIMERS,
    maxLocations: business ? UNLIMITED : 1,
    maxMembers: MEMBER_LIMITS[plan],
    allergens: proPlus,
    posImport: proPlus,
    accountingNorms: proPlus,
    maxStockItems: proPlus ? UNLIMITED : FREE_MAX_STOCK_ITEMS,
    multiUser: proPlus,
    roles: business,
    foodCostCalculator: true,
    priceHistory: proPlus,
    foodCostAlarm: proPlus,
    stockAlerts: proPlus,
    purchaseOrders: proPlus,
    foodCostVariance: proPlus,
    basicReports: proPlus,
    prepListPdf: proPlus,
    pdfExcelReports: business,
    offlineCachedRecipes: true,
    trialEligible: plan === "free",
    stockTracking: true,
    stockWriteOff: proPlus,
    stockRestock: proPlus,
    stockInventory: proPlus,
    stockMoveAudit: business,
    wasteLog: proPlus,
    dailyBrief: true,
    reviewAlerts: proPlus,
    wasteExportCsv: proPlus,
    wasteExportPdfXlsx: proPlus,
    haccp: proPlus,
    scheduling: proPlus,
    scheduleInsights: proPlus,
    scheduleRequests: business,
    tableReservations: proPlus,
  };
}

/**
 * Lowest plan that unlocks a boolean flag (lock chip label), scanned from
 * getEntitlements so the chip can never disagree with the gate.
 */
export function minPlanFor(flag: EntitlementFlag): PlanId | null {
  for (const plan of PLAN_IDS) {
    if (getEntitlements(plan)[flag]) return plan;
  }
  return null;
}

export function isUnlimited(max: number): boolean {
  return !Number.isFinite(max) || max >= Number.MAX_SAFE_INTEGER;
}

export function canCreateRecipe(plan: PlanId, currentCount: number): boolean {
  const { maxRecipes } = getEntitlements(plan);
  return isUnlimited(maxRecipes) || currentCount < maxRecipes;
}

export function canCreateIngredient(
  plan: PlanId,
  currentCount: number
): boolean {
  const { maxIngredients } = getEntitlements(plan);
  return isUnlimited(maxIngredients) || currentCount < maxIngredients;
}

export function canCreateTemplate(
  plan: PlanId,
  currentCount: number
): boolean {
  const { maxShiftTemplates } = getEntitlements(plan);
  return isUnlimited(maxShiftTemplates) || currentCount < maxShiftTemplates;
}

export function canStartTimer(plan: PlanId, activeCount: number): boolean {
  const { maxTimers } = getEntitlements(plan);
  return isUnlimited(maxTimers) || activeCount < maxTimers;
}

/** True when another stock_levels row may be created (existing rows never blocked). */
export function canAddStockItem(plan: PlanId, currentCount: number): boolean {
  const { maxStockItems } = getEntitlements(plan);
  return isUnlimited(maxStockItems) || currentCount < maxStockItems;
}

export function planDisplayName(plan: PlanId): string {
  switch (plan) {
    case "pro":
      return "Pro";
    case "business":
      return "Business";
    default:
      return "Free";
  }
}

/** Pro-tier feature unlock (price history, variance, multi-timer, …). */
export function hasProFeatures(plan: PlanId): boolean {
  return hasMinPlan(plan, "pro");
}

/** Any paid plan (not free). */
export function isPaidPlan(plan: PlanId): boolean {
  return plan !== "free";
}
