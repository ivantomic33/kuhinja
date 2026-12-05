import {
  getEntitlements,
  isUnlimited,
  type PlanEntitlements,
  type PlanId,
} from "@/lib/plan/entitlements";

export type PlanKey = PlanId;

export type CompareRow = {
  label: string;
  values: Record<PlanKey, string | boolean>;
  badge?: string;
  note?: string;
};

export type CompareGroup = {
  title: string;
  rows: CompareRow[];
};

const PLANS = ["free", "pro", "business"] as const;

const FLAGS = {
  free: getEntitlements("free"),
  pro: getEntitlements("pro"),
  business: getEntitlements("business"),
} as const satisfies Record<PlanKey, PlanEntitlements>;

function cells(
  pick: (flags: PlanEntitlements, plan: PlanKey) => string | boolean,
): Record<PlanKey, string | boolean> {
  return {
    free: pick(FLAGS.free, "free"),
    pro: pick(FLAGS.pro, "pro"),
    business: pick(FLAGS.business, "business"),
  };
}

function capLabel(value: number) {
  return isUnlimited(value) ? "∞" : String(value);
}

function wasteExportLabel(flags: PlanEntitlements) {
  if (flags.wasteExportPdfXlsx) return "PDF/Excel";
  if (flags.wasteExportCsv) return "CSV";
  return false;
}

const SUPPORT: Record<PlanKey, string> = {
  free: "Česta pitanja",
  pro: "E-pošta, brži odgovor",
  business: "Lično uvođenje",
};

/** Pro+ schedule, matching `PLANS[plan].features.schedule`. */
function hasSchedule(plan: PlanKey) {
  return plan !== "free";
}

export const COMPARE_GROUPS: CompareGroup[] = [
  {
    title: "Recepti i food cost",
    rows: [
      { label: "Recepti", values: cells((flags) => capLabel(flags.maxRecipes)) },
      { label: "Sastojci", values: cells((flags) => capLabel(flags.maxIngredients)) },
      {
        label: "Kalkulator troška porcije i skaliranje",
        values: cells((flags) => flags.foodCostCalculator),
      },
      {
        label: "Upozorenja o food cost-u",
        values: cells((flags) => flags.foodCostAlarm),
      },
      {
        label: "Istorija cena i odstupanje troškova",
        values: cells((flags) => flags.priceHistory && flags.foodCostVariance),
      },
      { label: "Alergeni sa PDF-om", values: cells((flags) => flags.allergens) },
      {
        label: "Normativi za knjigovođu (PDF/Excel)",
        values: cells((flags) => flags.accountingNorms),
        badge: "Novo",
        note: "Pro+",
      },
    ],
  },
  {
    title: "Zalihe i trebovanje",
    rows: [
      {
        label: "Stavke u trebovanju",
        values: cells((flags) => capLabel(flags.maxStockItems)),
      },
      {
        label: "Otpis i dopuna sa cenom",
        values: cells((flags) => flags.stockWriteOff && flags.stockRestock),
      },
      { label: "Inventura", values: cells((flags) => flags.stockInventory) },
      {
        label: "Narudžbenice sa PDF-om",
        values: cells((flags) => flags.purchaseOrders),
      },
      { label: "Izvoz otpada", values: cells(wasteExportLabel) },
    ],
  },
  {
    title: "Prodaja i izveštaji",
    rows: [
      {
        label: "Jutarnji brief na Tabli",
        values: cells((flags) => flags.dailyBrief),
        badge: "Novo",
      },
      {
        label: "Food cost posle prodaje",
        values: cells((_flags, plan) => hasSchedule(plan)),
      },
      {
        label: "Uvoz prodaje iz kase (CSV/Excel)",
        values: cells((flags) => flags.posImport),
        badge: "Novo",
        note: "Pro+",
      },
      {
        label: "Zbirni mesečni izveštaji (PDF/Excel)",
        values: cells((flags) => flags.pdfExcelReports),
      },
    ],
  },
  {
    title: "Gosti i recenzije",
    rows: [
      {
        label: "Google recenzije u aplikaciji i odgovaranje",
        values: cells((flags) => flags.reviewAlerts),
        badge: "Novo",
        note: "Pro+",
      },
      {
        label: "Upozorenje i e-pošta za ocene 1–3★",
        values: cells((flags) => flags.reviewAlerts),
      },
      {
        label: "Stolovi: raspored sale i rezervacije",
        values: cells((flags) => flags.tableReservations),
        badge: "Novo",
        note: "Pro+",
      },
    ],
  },
  {
    title: "Raspored",
    rows: [
      {
        label: "Nedeljni raspored i link za radnike",
        values: cells((_flags, plan) => hasSchedule(plan)),
      },
      {
        label: "Šabloni pripreme smene",
        values: cells((flags) => capLabel(flags.maxShiftTemplates)),
      },
      {
        label: "Tajmeri odjednom",
        values: cells((flags) => capLabel(flags.maxTimers)),
      },
      {
        label: "Zaposleni vide svoje smene, zahtevi i zamene",
        values: cells((flags) => flags.multiUser),
      },
      {
        label: "Izveštaj sati za knjigovođu",
        values: cells((_flags, plan) => plan === "business"),
      },
    ],
  },
  {
    title: "Tim i pristup",
    rows: [
      {
        label: "Korisnici",
        values: cells((flags) => String(flags.maxMembers)),
      },
      {
        label: "Lokali",
        values: cells((flags) => (isUnlimited(flags.maxLocations) ? "Više" : String(flags.maxLocations))),
      },
      {
        label: "Uloge i evidencija izmena zaliha",
        values: cells((flags) => flags.roles && flags.stockMoveAudit),
      },
    ],
  },
  {
    title: "Podrška",
    rows: [
      {
        label: "Rad bez interneta",
        values: cells((flags) => flags.offlineCachedRecipes),
      },
      { label: "Podrška", values: cells((_flags, plan) => SUPPORT[plan]) },
    ],
  },
];

export function getCompareValues(plan: PlanKey): Record<string, string | boolean> {
  const result: Record<string, string | boolean> = {};
  for (const group of COMPARE_GROUPS) {
    for (const row of group.rows) {
      result[row.label] = row.values[plan];
    }
  }
  return result;
}

export const COMPARE_PLAN_KEYS = PLANS;

/**
 * Premium page table "Šta dobijaš u kom paketu" (§9.11). Row labels are the
 * mockup's; every value is derived from `getEntitlements` (never hard-coded).
 */
export const PREMIUM_COMPARE_ROWS: CompareRow[] = [
  { label: "Recepti", values: cells((flags) => capLabel(flags.maxRecipes)) },
  { label: "Sastojci", values: cells((flags) => capLabel(flags.maxIngredients)) },
  { label: "Stavke na stanju", values: cells((flags) => capLabel(flags.maxStockItems)) },
  { label: "Šabloni pripreme", values: cells((flags) => capLabel(flags.maxShiftTemplates)) },
  { label: "Jutarnji brief na Tabli", values: cells((flags) => flags.dailyBrief) },
  { label: "Google recenzije i upozorenja na loše ocene", values: cells((flags) => flags.reviewAlerts) },
  { label: "Stolovi i rezervacije", values: cells((flags) => flags.tableReservations) },
  { label: "Alergeni", values: cells((flags) => flags.allergens) },
  { label: "Upozorenja: zalihe i food cost", values: cells((flags) => flags.stockAlerts && flags.foodCostAlarm) },
  { label: "Otpis i dopuna sa cenom", values: cells((flags) => flags.stockWriteOff && flags.stockRestock) },
  { label: "Raspored: upozorenja i trošak rada", values: cells((flags) => flags.scheduleInsights) },
  { label: "Narudžbenice i inventura", values: cells((flags) => flags.purchaseOrders && flags.stockInventory) },
  { label: "Uvoz iz kase i normativi", values: cells((flags) => flags.posImport && flags.accountingNorms) },
  { label: "Zaposleni vide svoje smene i traže zamene", values: cells((flags) => flags.scheduleRequests) },
  { label: "Više lokala i izveštaji za knjigovođu", values: cells((flags) => isUnlimited(flags.maxLocations) && flags.pdfExcelReports) },
  {
    label: "Korisnici",
    values: cells((flags) => String(flags.maxMembers)),
  },
];
