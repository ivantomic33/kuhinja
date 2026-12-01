import { describe, expect, it } from "vitest";
import * as compare from "./compare";
import { COMPARE_GROUPS, COMPARE_PLAN_KEYS, type PlanKey } from "./compare";
import {
  BUSINESS_MAX_MEMBERS,
  getEntitlements,
  isUnlimited,
  type PlanEntitlements,
} from "@/lib/plan/entitlements";

function row(label: string) {
  const found = COMPARE_GROUPS.flatMap((group) => group.rows).find((item) => item.label === label);
  expect(found, `missing compare row: ${label}`).toBeTruthy();
  return found!;
}

describe("plan compare matrix", () => {
  it("uses the approved six groups and 25 Serbian rows", () => {
    expect(COMPARE_GROUPS.map((group) => group.title)).toEqual([
      "Recepti i food cost",
      "Zalihe i trebovanje",
      "Prodaja i izveštaji",
      "Raspored",
      "Tim i pristup",
      "Podrška",
    ]);
    expect(COMPARE_GROUPS.flatMap((group) => group.rows)).toHaveLength(25);

    const labels = COMPARE_GROUPS.flatMap((group) => group.rows.map((item) => item.label)).join("\n");
    expect(labels).not.toMatch(/Food cost variance|Purchase orders|Dedicated account manager/i);
    expect(labels).toContain("Uvoz prodaje iz kase (CSV/Excel)");
    expect(labels).toContain("Normativi za knjigovođu (PDF/Excel)");
    expect(labels).toContain("Nedeljni raspored i link za radnike");
  });

  it("does not use English labels in compare data", () => {
    const copy = [
      ...COMPARE_GROUPS.map((group) => group.title),
      ...COMPARE_GROUPS.flatMap((group) => group.rows.map((item) => item.label)),
    ].join("\n");
    expect(copy).not.toMatch(
      /Food cost variance|Purchase orders|Dedicated account manager|Most popular|Recipes|Ingredients|Members|Locations|Support|Inventory|Offline|Roles|Reports|Schedule|Allergens|Waste export/i,
    );
  });

  it("does not export a local getEntitlements helper", () => {
    expect("getEntitlements" in compare).toBe(false);
  });

  it("marks Pro+ rows with the Novo badge", () => {
    expect(row("Normativi za knjigovođu (PDF/Excel)")).toMatchObject({
      badge: "Novo",
      note: "Pro+",
    });
    expect(row("Uvoz prodaje iz kase (CSV/Excel)")).toMatchObject({
      badge: "Novo",
      note: "Pro+",
    });
  });

  it("keeps Starter on the weekly schedule row", () => {
    expect(row("Nedeljni raspored i link za radnike").values.starter).toBe(true);
    expect(row("Nedeljni raspored i link za radnike").values.free).toBe(false);
  });

  it("shows 1 / 3 / 10 / 15 / 25+ seats while Business stays capped at 25", () => {
    expect(row("Korisnici").values).toEqual({
      free: "1",
      starter: "3",
      pro: "10",
      team: "15",
      business: "25+",
    });
    expect(getEntitlements("business").maxMembers).toBe(BUSINESS_MAX_MEMBERS);
  });

  it("agrees with getEntitlements() and the Starter+ schedule rule", () => {
    const mappedBool: Array<[string, (flags: PlanEntitlements, plan: PlanKey) => boolean]> = [
      ["Kalkulator troška porcije i skaliranje", (flags) => flags.foodCostCalculator],
      ["Upozorenja o food cost-u", (flags) => flags.foodCostAlarm],
      ["Istorija cena i odstupanje troškova", (flags) => flags.priceHistory && flags.foodCostVariance],
      ["Alergeni sa PDF-om", (flags) => flags.allergens],
      ["Normativi za knjigovođu (PDF/Excel)", (flags) => flags.accountingNorms],
      ["Otpis i dopuna sa cenom", (flags) => flags.stockWriteOff && flags.stockRestock],
      ["Inventura", (flags) => flags.stockInventory],
      ["Narudžbenice sa PDF-om", (flags) => flags.purchaseOrders],
      ["Food cost posle prodaje", (_flags, plan) => plan !== "free"],
      ["Uvoz prodaje iz kase (CSV/Excel)", (flags) => flags.posImport],
      ["Zbirni mesečni izveštaji (PDF/Excel)", (flags) => flags.pdfExcelReports],
      ["Nedeljni raspored i link za radnike", (_flags, plan) => plan !== "free"],
      ["Zaposleni vide svoje smene, zahtevi i zamene", (flags) => flags.multiUser],
      ["Izveštaj sati za knjigovođu", (_flags, plan) => plan === "business"],
      ["Uloge i evidencija izmena zaliha", (flags) => flags.roles && flags.stockMoveAudit],
      ["Rad bez interneta", (flags) => flags.offlineCachedRecipes],
    ];

    const mappedCaps: Array<[string, (flags: PlanEntitlements) => number, (value: number, plan: PlanKey) => string]> = [
      ["Recepti", (flags) => flags.maxRecipes, (value) => (isUnlimited(value) ? "∞" : String(value))],
      ["Sastojci", (flags) => flags.maxIngredients, (value) => (isUnlimited(value) ? "∞" : String(value))],
      ["Stavke u trebovanju", (flags) => flags.maxStockItems, (value) => (isUnlimited(value) ? "∞" : String(value))],
      ["Šabloni pripreme smene", (flags) => flags.maxShiftTemplates, (value) => (isUnlimited(value) ? "∞" : String(value))],
      ["Tajmeri odjednom", (flags) => flags.maxTimers, (value) => (isUnlimited(value) ? "∞" : String(value))],
      [
        "Korisnici",
        (flags) => flags.maxMembers,
        (value, plan) => (plan === "business" ? `${BUSINESS_MAX_MEMBERS}+` : String(value)),
      ],
      ["Lokali", (flags) => flags.maxLocations, (value) => (isUnlimited(value) ? "Više" : String(value))],
    ];

    const support: Record<PlanKey, string> = {
      free: "Česta pitanja",
      starter: "E-pošta",
      pro: "E-pošta, brži odgovor",
      team: "Prioritetna",
      business: "Lično uvođenje",
    };

    const mappedLabels = [
      ...mappedBool.map(([label]) => label),
      ...mappedCaps.map(([label]) => label),
      "Izvoz otpada",
      "Podrška",
    ];
    expect(COMPARE_GROUPS.flatMap((group) => group.rows.map((item) => item.label)).sort()).toEqual(
      [...mappedLabels].sort(),
    );

    for (const plan of COMPARE_PLAN_KEYS) {
      const flags = getEntitlements(plan);

      for (const [label, pick] of mappedBool) {
        expect(row(label).values[plan], `${label} / ${plan}`).toBe(pick(flags, plan));
      }

      for (const [label, pick, format] of mappedCaps) {
        expect(row(label).values[plan], `${label} / ${plan}`).toBe(format(pick(flags), plan));
      }

      const waste = flags.wasteExportPdfXlsx ? "PDF/Excel" : flags.wasteExportCsv ? "CSV" : false;
      expect(row("Izvoz otpada").values[plan], `Izvoz otpada / ${plan}`).toBe(waste);
      expect(row("Podrška").values[plan], `Podrška / ${plan}`).toBe(support[plan]);
    }

    expect(row("Uvoz prodaje iz kase (CSV/Excel)").values).toMatchObject({
      free: false,
      starter: false,
      pro: true,
      team: true,
      business: true,
    });
    expect(row("Normativi za knjigovođu (PDF/Excel)").values).toMatchObject({
      free: false,
      starter: false,
      pro: true,
      team: true,
      business: true,
    });
  });
});

describe("PREMIUM_COMPARE_ROWS (§9.11)", () => {
  it("keeps the mockup row order and derives values from entitlements", async () => {
    const { PREMIUM_COMPARE_ROWS } = await import("./compare");
    const { getEntitlements, isUnlimited } = await import("@/lib/plan/entitlements");
    expect(PREMIUM_COMPARE_ROWS.map((row) => row.label)).toEqual([
      "Recepti", "Sastojci", "Stavke na stanju", "Šabloni pripreme", "Alergeni",
      "Upozorenja: zalihe i food cost", "Otpis i dopuna sa cenom", "Raspored: upozorenja i trošak rada",
      "Narudžbenice i inventura", "Uvoz iz kase i normativi", "Zaposleni vide svoje smene i traže zamene",
      "Više lokala i izveštaji za knjigovođu", "Korisnici",
    ]);
    const row = (label: string) => PREMIUM_COMPARE_ROWS.find((r) => r.label === label)!;
    for (const plan of ["free", "starter", "pro", "team", "business"] as const) {
      const flags = getEntitlements(plan);
      expect(row("Recepti").values[plan]).toBe(isUnlimited(flags.maxRecipes) ? "∞" : String(flags.maxRecipes));
      expect(row("Raspored: upozorenja i trošak rada").values[plan]).toBe(flags.scheduleInsights);
      expect(row("Zaposleni vide svoje smene i traže zamene").values[plan]).toBe(flags.scheduleRequests);
    }
  });
});
