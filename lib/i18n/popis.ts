import { pluralSr } from "@/lib/i18n/plural";

/** Popis (/popis): count what is really on the shelf and correct the stock. */
export const popisSr = {
  title: "Popis",
  lead: "Prebrojiš šta stvarno imaš, upišeš — stanje se ispravi samo.",
  never: "Još nisi radio popis",
  lastDone: (days: number) =>
    days === 0 ? "Poslednji popis: danas" : `Poslednji popis: pre ${days} ${pluralSr(days, "dan", "dana", "dana")}`,

  introTitle: "Pre nego što kreneš",
  introWhen: "Popis ima smisla samo ako ga radiš redovno — jednom nedeljno ili jednom mesečno.",
  introRare:
    "Ako ga radiš retko (dva-tri puta godišnje), razlike se gomilaju mesecima. Vidiš da fali, ali ne znaš kada ni zašto — tada ti ova funkcija neće pomoći.",
  introFixTitle: "Šta popis ispravlja",
  introShort: "Manjak",
  introShortText:
    "Ima manje nego što aplikacija misli: neprijavljen otpis, veća porcija od recepta, greška u trebovanju ili prijemu robe.",
  introOver: "Višak",
  introOverText: "Ima više: prodaja nije uneta, roba je primljena bez upisa ili je jedinica pogrešna u sastojku.",
  introHow:
    "Broji na isti dan u nedelji (ili mesecu), pre isporuke i pre otvaranja. Svaki sledeći popis poredi se sa prethodnim, pa vidiš tačno gde gubiš.",
  freqLabel: "Koliko često ćeš raditi popis?",
  freqWeekly: "Jednom nedeljno",
  freqMonthly: "Jednom mesečno",
  introStart: "Razumem, počni popis",
  introReopen: "Kako radi popis?",
  introClose: "Sakrij",

  dueIn: (days: number) => `Sledeći za ${days} ${pluralSr(days, "dan", "dana", "dana")}`,
  dueToday: "Danas je dan za popis",
  overdue: (days: number) =>
    `Kasniš ${days} ${pluralSr(days, "dan", "dana", "dana")} — što duže čekaš, teže je naći uzrok razlike`,
  firstHint: "Prvi popis je početna tačka. Odstupanja od recepata vidiš od drugog popisa.",

  search: "Pretraži sastojak…",
  colName: "Sastojak",
  colExpected: "Po aplikaciji",
  colCounted: "Prebrojano",
  colDiff: "Razlika",
  notCounted: "Nije prebrojano",
  fillExpected: "Isto kao u aplikaciji",
  invalid: "Unesi količinu od nula ili više.",
  emptyTracked: "U Skladištu još nema stavki. Dodaj početno stanje, pa onda radi popis.",
  emptySearch: "Nema sastojka za ovu pretragu.",
  toSkladiste: "Otvori Skladište",
  progress: (done: number, total: number) => `Prebrojano ${done} od ${total}`,
  shortTotal: "Manjak",
  overTotal: "Višak",
  skippedNote: "Prazna polja se preskaču — to stanje ostaje kakvo jeste.",
  save: "Sačuvaj popis",
  saveNone: "Upiši bar jednu prebrojanu količinu.",
  saved: "Popis je sačuvan i stanje je ispravljeno.",
  savedTitle: "Popis sačuvan",
  savedText: (fixed: number) =>
    fixed === 0
      ? "Sve se slaže sa aplikacijom — nema ispravki."
      : `Ispravljeno ${fixed} ${pluralSr(fixed, "stanje", "stanja", "stanja")}.`,
  showVariance: "Pogledaj odstupanja",
  again: "Novi popis",

  lockedTitle: "Popis je dostupan od Pro paketa",
  lockedText: "Prebroji stanje jednom nedeljno ili mesečno i aplikacija sama ispravi manjak i višak.",
  din: "din",
} as const;
