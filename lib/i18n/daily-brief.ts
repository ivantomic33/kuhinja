/** Tabla — Jutarnji pregled (owner/manager), ti form. */
import { pluralSr } from "@/lib/i18n/plural";
export const dailyBriefCopy = {
  title: "Jutarnji pregled",
  aria: "Jutarnji pregled za juče",
  sales: {
    title: "Prodaja juče",
    revenue: "Prihod",
    portions: "Porcija",
    total: "Ukupno:",
    portionsCount: (n: string) => `(${n} porcija)`,
    foodCost: "Trošak namirnica",
    vs: (day: string) => `vs ${day}`,
    noCompare: (day: string) => `Nema prodaje za ${day}`,
    emptyTitle: "Juče nema uvezene prodaje",
    emptyBody: "Uvezi izveštaj sa kase da vidiš prihod i najbolja jela.",
    emptyCta: "Uvezi prodaju",
  },
  top: {
    title: "Najbolja jela",
    line: (portions: string, revenue: string) => `${portions} porc. · ${revenue} din`,
    noCost: "bez cene koštanja",
    empty: "Nema prodatih jela.",
    unknown: "Nepoznato jelo",
  },
  stock: {
    title: "Zalihe na izmaku",
    none: "nestalo",
    shifts: (n: string) => `još ~${n} smene`,
    underMin: (min: string) => `min ${min}`,
    more: (n: number) => `+ još ${n} na listi`,
    empty: "Sve zalihe su iznad minimuma.",
    unavailable: "Zalihe trenutno nisu dostupne.",
  },
  warnings: {
    title: "Upozorenja",
    empty: "Nema upozorenja. Mirno jutro.",
    dayOverTarget: (pct: string, max: string) => `Trošak namirnica juče ${pct} — iznad cilja (${max})`,
    dishesOverTarget: (count: number, worst: string, pct: string) =>
      count === 1 ? `${worst} iznad cilja (${pct})` : `${count} jela iznad cilja · najgore ${worst} (${pct})`,
    revenueDrop: (pct: string, day: string) => `Prihod ${pct} u odnosu na ${day}`,
    missingCost: (count: number) =>
      count === 1 ? "1 prodato jelo nema cenu koštanja" : `${count} prodatih jela nema cenu koštanja`,
    waste: (amount: string) => `Otpad juče: ${amount} din`,
    priceUp: (name: string, pct: string) => `${name} poskupeo ${pct}`,
    consumption: (count: number, worst: string, pct: string | null, amount: string) => {
      const detail = `${worst}${pct ? ` ${pct}` : ""} (${amount} din)`;
      return count === 1 ? `Popis: ${detail} odstupa od normativa` : `Popis: ${count} ${pluralSr(count, "sastojak odstupa", "sastojka odstupaju", "sastojaka odstupa")} · najviše ${detail}`;
    },
    draftOrders: (count: number) =>
      count === 1 ? "1 porudžbina čeka u nacrtu" : `${count} porudžbina čeka u nacrtu`,
  },
} as const;
