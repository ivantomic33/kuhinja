import { pluralSr } from "@/lib/i18n/plural";

/** Serbian copy for POS / cash-register import (Uvoz iz kase). */
export const posImportSr = {
  nav: "Uvoz",
  title: "Uvoz iz kase",
  subtitle: "Ubaci dnevni izveštaj i upari ga sa receptima.",
  lockedTitle: "Uvoz iz kase je deo Pro paketa",
  lockedBody: "Sa Pro paketom uvoziš prodaju iz kase i pratiš utrošak.",
  lockedCta: "Pogledaj pakete",
  noWorkspace: "Nema aktivnog radnog prostora.",

  stepsAria: "Koraci uvoza",
  stepUpload: "Izveštaj",
  stepUploadSub: "CSV ili Excel iz kase",
  stepMatchSub: "artikli i recepti",
  stepReviewSub: "stanje i trošak namirnica",
  stepMatch: "Uparivanje",
  stepReview: "Pregled",
  stepDone: "Završeno",

  dailyReport: "Dnevni izveštaj",
  dropTitle: "Prevuci fajl ovde",
  dropHint: "ili",
  dropBrowse: "izaberi sa računara",
  dropKeyboard: "Pritisni Enter ili razmak da izabereš fajl.",
  dropTypes: "CSV ili XLSX do 5 MB",
  removeFile: "Ukloni fajl",
  parsing: "Čitam fajl…",
  parsedOk: "Fajl je pročitan.",

  saleDate: "Datum prodaje",
  saleDateHint: "Format: dd.mm.yyyy.",
  posFormat: "Format kase",
  formatAuto: "Prepoznaj automatski",
  formatColumns: "Kolone: Artikal, Količina, Iznos",

  loadAndMatch: "Učitaj i upari",
  backToUpload: "Nazad na unos",
  backToMatch: "Nazad na uparivanje",
  continueToReview: "Nastavi na pregled",
  confirmImport: "Potvrdi uvoz",
  confirming: "Upisujem uvoz…",
  /** Q11 success toast — short confirmation after apply. */
  confirmSuccess: "Uvoz je sačuvan. Stanje je ažurirano.",
  confirmError: "Uvoz nije sačuvan. Pokušaj ponovo.",
  duplicateImport:
    "Ovaj fajl je već uvezen. Izvezi novi izveštaj ili izaberi drugi fajl.",

  matchRemember: "Zapamti",
  matchRememberHint: "Sačuvaj uparivanje za sledeći uvoz",

  howToTitle: "Kako da izvezeš izveštaj",
  howToBody:
    "Iz kase izvezi dnevni promet kao CSV ili XLSX. Treba kolona sa nazivom artikla i količinom; iznos je opcion.",
  howToTip1: "Sačuvaj izveštaj sa računara (ne sken).",
  howToTip2: "Jedan dan = jedan fajl.",
  howToTip3: "Stari .xls format nije podržan — sačuvaj kao .xlsx.",
  guideTitle: "Kako treba da izgleda fajl (CSV ili Excel)",
  guideLead: "Prva vrsta su nazivi kolona, ispod je jedan artikal po redu. Dovoljne su dve kolone: naziv i količina.",
  guideSteps: [
    "U kasi izvezi dnevni promet (izveštaj prodaje po artiklima) kao .csv ili .xlsx.",
    "Proveri da prva vrsta ima nazive kolona kao u tabeli ispod.",
    "Prevuci fajl ovde. Foodrino upari artikle sa receptima, ti samo potvrdiš.",
  ],
  guideColsTitle: "Kolone",
  guideColName: "Kolona",
  guideColNames: "Može da se zove",
  guideRequired: "obavezno",
  guideOptional: "opciono",
  guideCols: [
    { field: "Artikal", names: "artikal, naziv, proizvod, stavka, roba, item, name", required: true },
    { field: "Količina", names: "kolicina, količina, kol, kom, komada, qty, quantity", required: true },
    { field: "Iznos", names: "iznos, ukupno, vrednost, promet, cena, total, amount", required: false },
    { field: "Datum", names: "datum, dan, date, datum prodaje", required: false },
  ],
  guideExampleTitle: "Primer",
  guideExample: [
    ["Artikal", "Količina", "Iznos"],
    ["Pljeskavica", "24", "16800"],
    ["Ćevapi 10 kom", "18", "14400"],
    ["Šopska salata", "11", "4950"],
  ],
  guideTipsTitle: "Saveti",
  guideTip4: "Količina je broj prodatih porcija (bez \"kom\" ili \"x\" u ćeliji). Decimalni zarez i tačka rade oba.",
  guideTip5: "Ako nema naziva kolona, čitamo redom: 1. naziv, 2. količina, 3. iznos.",
  guideDownload: "Preuzmi primer (.csv)",

  recentTitle: "Poslednji uvozi",
  recentEmpty: "Još nema uvoza.",
  recentCount: (n: number) =>
    `${n} ${pluralSr(n, "uvoz", "uvoza", "uvoza")}`,
  recentApplied: "Skinuto sa stanja",
  recentUndone: "Poništen",
  recentUndo: "Poništi",
  recentUndoing: "Poništavam…",
  recentUndoSuccess: "Uvoz je poništen. Stanje je vraćeno.",
  recentUndoError: "Poništavanje nije uspelo.",
  recentLines: (n: number) =>
    `${n} ${pluralSr(n, "stavka", "stavke", "stavki")}`,

  rowsLabel: (n: number) =>
    `${n} ${pluralSr(n, "artikal", "artikla", "artikala")}`,
  qtyLabel: "Količina",
  amountLabel: "Iznos",
  totalQty: "Ukupna količina",
  totalAmount: "Ukupan iznos",
  skippedRows: (n: number) =>
    n <= 0
      ? ""
      : `Preskočeno ${n} ${pluralSr(n, "red", "reda", "redova")}.`,

  // Match step
  matchTitle: "Upari artikle sa receptima",
  matchSubtitle:
    "Automatski predlog po sličnosti imena. Proveri predloge pre pregleda.",
  matchColPos: "Artikal iz kase",
  matchColRecipe: "Recept",
  matchColScore: "Sličnost",
  matchColStatus: "Status",
  matchPickRecipe: "Izaberi recept",
  matchNoRecipe: "Bez recepta",
  matchSkip: "Preskoči",
  matchUnskip: "Vrati",
  matchEmptyRecipes: "Nema recepata u radnom prostoru. Dodaj recept pa pokušaj ponovo.",
  matchNeedOne:
    "Upari bar jedan artikal sa receptom da nastaviš na pregled.",
  filterAria: "Filter uparivanja",
  filterAll: "Svi",
  filterMatched: "Upareno",
  filterSuggested: "Predlog",
  filterUnmatched: "Bez para",
  filterSkipped: "Preskočeno",
  statusMatched: "Upareno",
  statusSuggested: "Predlog",
  statusUnmatched: "Bez para",
  statusSkipped: "Preskočeno",
  matchCount: (matched: number, total: number) =>
    `Upareno ${matched} od ${total}`,

  // Review step
  reviewTitle: "Pregled skidanja sa stanja",
  reviewSubtitle: "Proveri utrošak pre potvrde. Ništa se još ne upisuje.",
  kpiMatched: "Uparenih jela",
  kpiPortions: "Porcija",
  kpiPosAmount: "Iznos iz kase",
  kpiFoodCost: "Trošak namirnica",
  kpiDeductionValue: "Vrednost utroška",
  kpiIngredients: "Sastojaka",
  deductionsTitle: "Skidanje sa stanja",
  deductionsEmpty: "Nema sastojaka za skidanje.",
  colIngredient: "Sastojak",
  colBefore: "Pre",
  colDelta: "Skida se",
  colAfter: "Posle",
  foodCostTitle: "Trošak namirnica po jelu",
  foodCostEmpty: "Nema podataka o trošku namirnica.",
  foodCostDish: "Jelo",
  foodCostPortions: "Porcije",
  foodCostCost: "Trošak",
  foodCostPct: "FC %",
  warningNegative: (n: number) =>
    n <= 0
      ? ""
      : `${n} ${pluralSr(n, "sastojak ide", "sastojka idu", "sastojaka ide")} ispod nule posle uvoza.`,
  warningMissing: (n: number) =>
    n <= 0
      ? ""
      : `${n} ${pluralSr(n, "sastojak nema", "sastojka nemaju", "sastojaka nema")} evidentirano stanje.`,
  din: "din",

  // Errors
  errorUnreadable: "Fajl nije moguće pročitati.",
  errorTooLarge: "Fajl je veći od 5 MB.",
  errorUnsupported: "Podržani su samo CSV i XLSX fajlovi.",
  errorXls: "Stari .xls format nije podržan. Sačuvaj izveštaj kao .xlsx.",
  errorNoColumns: "Nisam pronašao kolone za artikal i količinu.",
  errorNoRows: "Nema redova sa količinom većom od nule.",
  errorOrigin: "Zahtev nije dozvoljen sa ove adrese.",
  errorUpgrade: "Uvoz iz kase zahteva Pro paket.",
  errorGeneric: "Uvoz nije uspeo. Pokušaj ponovo.",
  errorAuth: "Prijavi se da nastaviš.",
} as const;

export type PosImportCopy = typeof posImportSr;
