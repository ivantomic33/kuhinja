import { pluralSr } from "@/lib/i18n/plural";

/** Serbian copy for accounting norms (Normativi za knjigovođu). */
export const normativiSr = {
  nav: "Normativi",
  title: "Normativi",
  subtitle: "Izvezi normativ utroška po jelu za knjigovođu.",
  lockedTitle: "Normativi su deo Pro paketa",
  lockedBody:
    "Sa Pro paketom izvoziš normative utroška u PDF-u ili Excelu za knjigovođu.",
  lockedCta: "Pogledaj pakete",
  noWorkspace: "Nema aktivnog radnog prostora.",

  periodAria: "Period izveštaja",
  thisMonth: "Ovaj mesec",
  lastMonth: "Prošli mesec",
  quarter: "Kvartal",
  from: "Od",
  to: "Do",
  venue: "Lokal",
  includeSales: "Dodaj utrošak po prodaji",
  includeSalesHint: "Utrošak = bruto normativ × prodato u periodu.",

  searchPlaceholder: "Pretraži jela…",
  selectAll: "Izaberi sva",
  deselectAll: "Poništi izbor",
  selectedCount: (x: number, y: number) => `Izabrano ${x} od ${y} jela`,
  emptyList: "Nema jela za prikaz.",
  emptySearch: "Nema jela za ovu pretragu.",

  docLabel: "Normativ utroška",
  unitLine: (venueName: string) => `Jedinica: 1 porcija · ${venueName}`,
  metaPeriod: "Period",
  metaSold: "Prodato",
  metaPortionCost: "Trošak porcije",
  metaSellPrice: "Prodajna cena",
  colIngredient: "Sastojak",
  colUnit: "Jedinica",
  colNet: "Neto",
  colWaste: "Škart",
  colGross: "Normativ bruto",
  colUsage: "Utrošak u periodu",
  noPreview: "Izaberi jelo sa leve strane da vidiš pregled.",
  noIngredients: "Ovo jelo nema sastojaka.",
  portionsUnit: (n: number) =>
    `${formatInt(n)} ${pluralSr(n, "porcija", "porcije", "porcija")}`,

  cardDishes: "Jela u izvozu",
  cardPortions: "Porcija u periodu",
  cardValue: "Vrednost utroška",

  exportHint:
    "Normativ se računa iz recepata. Kad promeniš recept, menja se i normativ za naredni period.",
  exportExcel: "Excel",
  exportPdf: (x: number) =>
    `Izvezi PDF (${x} ${pluralSr(x, "jelo", "jela", "jela")})`,
  exportBusy: "Pripremam izvoz…",
  exportError: "Izvoz nije uspeo. Pokušaj ponovo.",
  exportEmpty: "Izaberi bar jedno jelo za izvoz.",

  currency: "RSD",
} as const;

function formatInt(value: number): string {
  return Math.round(value).toLocaleString("sr-Latn");
}
