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
  period: "Period",
  periodInvalid: "Od mora biti pre ili jednak Do.",
  loading: "Učitavam…",
  includeSales: "Utrošak po prodaji",
  includeSalesHint: "iz unete prodaje i uvoza iz kase",
  listTitle: "Jela",
  ingredientsCount: (n: number) =>
    `${formatInt(n)} ${pluralSr(n, "sastojak", "sastojka", "sastojaka")}`,
  portionsShort: (n: number) => `${formatInt(n)} porc.`,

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
  colUnit: "Jed.",
  colNet: "Neto",
  colWaste: "Škart",
  colGross: "Bruto",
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

  currency: "din",
} as const;

function formatInt(value: number): string {
  return Math.round(value).toLocaleString("sr-Latn");
}
