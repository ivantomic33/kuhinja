import {
  BookOpen,
  CalendarDays,
  ClipboardList,
  Droplets,
  FileText,
  Inbox,
  LayoutDashboard,
  Carrot,
  Trash2,
  Truck,
  Upload,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { NavKey } from "@/components/layout/nav-routes";

/**
 * In-app tutorial (/tutorijal): how every module works, in the order a new
 * kitchen sets things up. Serbian (Latin), informal "ti" like the rest of the app.
 */

export type TutorialModule = {
  /** Anchor id on the page and key for the "pročitano" progress. */
  id: string;
  title: string;
  icon: LucideIcon;
  href: string;
  /** Nav route this module maps to (lock chip by plan). */
  nav?: NavKey;
  /** Visible to the cook (kuvar). */
  cook: boolean;
  /** One sentence: what this is for. */
  summary: string;
  /** Numbered "how to" steps. */
  steps: string[];
  /** Concrete example with numbers. */
  example?: { title: string; lines: string[] };
  tips?: string[];
  /** Short note about which plan unlocks what. */
  planNote?: string;
  linkLabel: string;
};

export type GlossaryTerm = { term: string; definition: string };

export const tutorialCopy = {
  title: "Tutorijal",
  lead: "Kako TreuPlate radi, korak po korak: od prvog sastojka do rasporeda smena.",
  leadCook: "Šta radiš u TreuPlate kao kuvar: smena, recepti, trebovanje i tvoje smene.",
  start: "Kreni od početka",
  glossaryCta: "Rečnik pojmova",
  progress: (done: number, total: number) => `Pročitano ${done} od ${total}`,
  reset: "Poništi napredak",
  allDone: "Sve si prošao. Tutorijal ti je uvek tu ako nešto zaboraviš.",
  tocTitle: "Sadržaj",
  flowTitle: "Kako se sve povezuje",
  flowLead:
    "Svaki modul koristi podatke iz prethodnog. Zato ih podešavaš ovim redom — jednom, a posle sve radi samo.",
  flowLeadCook: "Ovako tvoj rad u kuhinji stiže do šefa.",
  stepLabel: (n: number) => `Korak ${n}`,
  stepsTitle: "Kako se radi",
  tipsTitle: "Saveti",
  markRead: "Označi kao pročitano",
  markedRead: "Pročitano",
  glossaryTitle: "Rečnik pojmova",
  glossaryLead: "Šta znači koja reč u aplikaciji.",
  glossarySearch: "Pretraži pojam…",
  glossaryEmpty: "Nema pojma za ovu pretragu.",
  helpTitle: "Treba ti još pomoći?",
  helpText: "Pogledaj česta pitanja ili pošalji tiket podršci — odgovaramo na srpskom.",
  helpFaq: "Česta pitanja",
  helpSupport: "Piši podršci",
  promoTitle: "Nov si ovde?",
  promoText: "Za 10 minuta saznaj kako rade sastojci, recepti, trebovanje i raspored.",
  promoCta: "Otvori tutorijal",
  promoDismiss: "Sakrij predlog za tutorijal",
} as const;

/** "Kako se sve povezuje" — šef. */
export const TUTORIAL_FLOW: Array<{ label: string; hint: string; target: string }> = [
  { label: "Sastojci", hint: "cene i škart", target: "sastojci" },
  { label: "Recepti", hint: "trošak porcije", target: "recepti" },
  { label: "Prodaja", hint: "ručno ili iz kase", target: "uvoz" },
  { label: "Skladište", hint: "skida se samo", target: "skladiste" },
  { label: "Trebovanje", hint: "šta fali", target: "trebovanje" },
  { label: "Narudžbenice", hint: "po dobavljaču", target: "narudzbenice" },
  { label: "Prijem robe", hint: "dopuni stanje", target: "narudzbenice" },
];

/** "Kako se sve povezuje" — kuvar. */
export const TUTORIAL_FLOW_COOK: Array<{ label: string; hint: string; target: string }> = [
  { label: "Moje smene", hint: "kad radiš", target: "raspored" },
  { label: "Smena", hint: "štikliraš pripremu", target: "smena" },
  { label: "Recepti", hint: "količine i postupak", target: "recepti" },
  { label: "Trebovanje", hint: "tražiš namirnicu", target: "trebovanje" },
  { label: "Šef", hint: "naruči i javi", target: "trebovanje" },
];

export const TUTORIAL_MODULES: TutorialModule[] = [
  {
    id: "tabla",
    title: "Tabla",
    icon: LayoutDashboard,
    href: "/dashboard",
    nav: "tabla",
    cook: false,
    summary:
      "Početni ekran za šefa. Na jednom mestu vidiš food cost, šta je nisko na stanju, šta čeka u trebovanju i brze akcije.",
    steps: [
      "Kad prvi put uđeš, gore vidiš karticu „Prvi koraci“. Prati je redom: sastojak → cena → recept → trošak porcije.",
      "Kartica „Zahteva pažnju“ pokazuje recepte iznad ciljnog food cost-a i namirnice koje nestaju.",
      "Brze akcije (novi sastojak, novi recept, unos prodaje) otvaraju formu bez traženja po meniju.",
    ],
    tips: ["Tabla se puni sama kako unosiš podatke — prazna tabla znači da još nema sastojaka i recepata."],
    linkLabel: "Otvori tablu",
  },
  {
    id: "sastojci",
    title: "Sastojci",
    icon: Carrot,
    href: "/ingredients",
    nav: "sastojci",
    cook: false,
    summary:
      "Spisak namirnica koje kupuješ, sa nabavnom cenom i škartom. Ovo je temelj — iz sastojaka se računa trošak svakog recepta.",
    steps: [
      "Klikni „Dodaj sastojak“.",
      "Upiši Naziv (npr. „Brašno T-400“).",
      "Izaberi Jedinicu u kojoj meriš: g, kg, ml, l, kom ili pak.",
      "Upiši Količinu pakovanja — koliko jedinica je u onome što kupuješ (džak od 25 kg → 25).",
      "Upiši Cenu pakovanja — koliko plaćaš ceo džak, gajbu ili kutiju. Aplikacija sama računa cenu po jedinici.",
      "Upiši Škart % — deo koji baciš pri čišćenju (ljuska, kosti, koren). Ako nema otpada, ostavi 0.",
      "Sačuvaj. U pregledu odmah vidiš cenu po jedinici i „stvarnu cenu“ sa škartom.",
    ],
    example: {
      title: "Primer: krompir",
      lines: [
        "Kupuješ džak od 10 kg za 800 din → 80 din/kg.",
        "Pri ljuštenju baciš oko 15 % → Škart 15.",
        "Stvarna cena: 80 ÷ 0,85 ≈ 94 din za kilogram očišćenog krompira.",
      ],
    },
    tips: [
      "Kad dobavljač promeni cenu, samo izmeni sastojak. Svi recepti sa tim sastojkom se preračunaju sami, a u listi vidiš oznaku „Cena ↑“.",
      "Imaš cenovnik u Excelu? Ubaci sve odjednom preko Uvoz → „Recepti i sastojci iz Excela“.",
      "Ikonica „?“ pored polja objašnjava šta da upišeš.",
    ],
    linkLabel: "Otvori sastojke",
  },
  {
    id: "recepti",
    title: "Recepti",
    icon: BookOpen,
    href: "/recipes",
    nav: "recepti",
    cook: true,
    summary:
      "Jela složena od tvojih sastojaka. TreuPlate računa koliko košta jedna porcija i koliki je food cost u odnosu na prodajnu cenu.",
    steps: [
      "Klikni „Dodaj recept“ i upiši Naziv, broj Porcija koje recept daje i Prodajnu cenu sa menija.",
      "Otvori recept i u kalkulatoru klikni „Dodaj sastojak“.",
      "Za svaki sastojak izaberi ga sa spiska i upiši količinu (npr. 180 g mesa, 0,05 l ulja).",
      "Klikni „Sačuvaj sastojke“. Proračun se ažurira uživo dok kucaš.",
      "Pročitaj rezultate: Trošak porcije, Food cost % i predloženu cenu po ciljnom food cost-u ili marži.",
      "Ako je predložena cena bolja, klikni „Primeni predloženu cenu“.",
      "Za veću seriju otvori „Skaler serije“: upišeš ciljne porcije i dobiješ preračunate količine i listu za nabavku.",
    ],
    example: {
      title: "Primer: pljeskavica 250 g",
      lines: [
        "Sastojci za 1 porciju koštaju 260 din.",
        "Prodajna cena na meniju je 900 din sa PDV-om (20 %) → 750 din bez PDV-a.",
        "Food cost = 260 ÷ 750 ≈ 35 %. Ako ti je cilj 30 %, TreuPlate predlaže cenu ≈ 1.040 din.",
      ],
    },
    tips: [
      "Kuvar vidi recepte i količine, ali ne vidi cene i food cost.",
    ],
    linkLabel: "Otvori recepte",
  },
  {
    id: "normativi",
    title: "Normativi",
    icon: FileText,
    href: "/normativi",
    nav: "normativi",
    cook: false,
    summary:
      "Normativ utroška po jelu za knjigovođu: koliko kog sastojka ide u jednu porciju, neto, škart i bruto. Pravi se automatski iz recepata.",
    steps: [
      "Izaberi period (ovaj mesec, prošli mesec, kvartal ili svoje datume).",
      "Uključi „Utrošak po prodaji“ ako želiš i ukupnu potrošnju iz unete prodaje.",
      "Štikliraj jela koja ti trebaju (ili „Izaberi sva“) i pogledaj pregled desno.",
      "Izvezi u PDF ili Excel i pošalji knjigovođi.",
    ],
    tips: ["Kad promeniš recept, normativ se menja za naredni period — stari izveštaji ostaju isti."],
    planNote: "Deo Pro paketa.",
    linkLabel: "Otvori normative",
  },
  {
    id: "skladiste",
    title: "Skladište",
    icon: Droplets,
    href: "/skladiste",
    nav: "skladiste",
    cook: false,
    summary:
      "Koliko čega imaš u frižideru, magacinu i zamrzivaču. Prodaja skida sastojke sa stanja sama, a minimum ti javlja pre nego što nešto nestane.",
    steps: [
      "Klikni „Dodaj stavku“ / „Dopuni“ i upiši koliko trenutno imaš (početno stanje).",
      "Za svaku stavku postavi Minimum — količinu ispod koje treba naručiti.",
      "Po želji izaberi Mesto: frižider, magacin ili zamrzivač.",
      "Kad stigne roba, klikni „Dopuni“ i upiši količinu (i nabavnu cenu).",
      "Kad nešto baciš ili se pokvari, upiši „Otpis“ sa razlogom.",
      "Na kraju dana „Unesi prodaju“ (ili ubaci izveštaj iz kase) — sastojci iz recepata se skidaju sa stanja.",
      "Povremeno uradi „Inventuru“: prebrojiš stvarno stanje i ispraviš razlike.",
    ],
    example: {
      title: "Statusi",
      lines: [
        "OK — iznad minimuma.",
        "Nisko — palo ispod minimuma, vreme je za nabavku.",
        "Nestalo — 0 na stanju.",
        "„Dovoljno za“ — procena koliko smena ti još traje, iz prosečne potrošnje.",
      ],
    },
    tips: [
      "Sve što padne ispod minimuma automatski se pojavljuje u Trebovanju.",
      "„Šta da nabavim“ pravi spisak za dobavljača koji kopiraš jednim klikom.",
      "„Istorija“ na stavci pokazuje svaki pokret: prodaju, dopunu, otpis.",
    ],
    planNote: "Dopuna sa cenom i otpis od Starter paketa, inventura od Pro.",
    linkLabel: "Otvori skladište",
  },
  {
    id: "trebovanje",
    title: "Trebovanje",
    icon: Inbox,
    href: "/trebovanje",
    nav: "trebovanje",
    cook: true,
    summary:
      "Spisak svega što kuhinji treba do sledeće nabavke. Puni se sam (ispod minimuma, nestalo) i iz zahteva kuvara, grupisano po dobavljaču.",
    steps: [
      "Kuvar: klikni „Šta ti treba?“, izaberi Namirnicu, upiši Količinu, izaberi Za kada (sutra ujutru, danas do 15:00, za vikend) i po želji Razlog. Pošalji šefu.",
      "Kuvar: u „Moji zahtevi“ pratiš status — Na čekanju → Naručeno → Primljeno (ili Odbijeno).",
      "Šef: otvori Trebovanje. Stavke su grupisane po dobavljaču, sa oznakom izvora: Ispod minimuma, Nestalo ili Zahtev.",
      "Šef: proveri i po potrebi promeni količinu u redu. Gore vidiš procenu nabavke u dinarima.",
      "Šef: ručno dodaj stavku sa „Dodaj stavku“ ako nešto fali.",
      "Šef: klikni „Napravi narudžbenice“ — za svakog dobavljača nastaje nacrt, ili „Štampaj listu“.",
    ],
    example: {
      title: "Primer",
      lines: [
        "Mleko padne na 3 l, minimum je 10 l → samo se dodaje u trebovanje kao „Ispod minimuma“.",
        "Kuvar zatraži 2 kg limuna „za vikend“ → stiže kao „Zahtev“ sa njegovim imenom.",
        "Šef jednim klikom pravi narudžbenicu za mlekaru i za piljara.",
      ],
    },
    tips: [
      "Pre nego što tražiš, pogledaj „Šta je već na spisku“ — ne moraš da tražiš dvaput.",
      "Kad šef ukloni zahtev, kuvar ga vidi kao „Odbijeno“.",
    ],
    planNote: "Free do 10 stavki. Narudžbenice iz trebovanja od Pro paketa.",
    linkLabel: "Otvori trebovanje",
  },
  {
    id: "narudzbenice",
    title: "Narudžbenice",
    icon: Truck,
    href: "/purchase-orders",
    nav: "narudzbenice",
    cook: false,
    summary:
      "Porudžbine dobavljačima. Nastaju iz trebovanja, šalješ ih kao PDF ili tekst, a na prijemu robe se stanje dopunjuje samo.",
    steps: [
      "Napravi ih iz Trebovanja ili klikni „Nova narudžbenica“.",
      "Nacrt: proveri stavke i količine. Nacrt možeš da menjaš do slanja.",
      "Klikni „Pošalji“ — preuzmi PDF ili kopiraj tekst za email / Viber. Status prelazi u „Čeka prijem“.",
      "Kad roba stigne, klikni „Primi robu“ i upiši stvarne količine i cene sa fakture.",
      "Stanje u skladištu se dopunjuje, a nove cene se upisuju u sastojke.",
    ],
    example: {
      title: "Tok narudžbenice",
      lines: ["Nacrt → Poslato (čeka prijem) → Primljeno."],
    },
    tips: ["Dobavljača sastojku dodeljuješ preko Uvoza iz Excela (kolona „Dobavljač“) — tako trebovanje zna kome šta ide."],
    planNote: "Deo Pro paketa.",
    linkLabel: "Otvori narudžbenice",
  },
  {
    id: "uvoz",
    title: "Uvoz",
    icon: Upload,
    href: "/uvoz",
    nav: "uvoz",
    cook: false,
    summary:
      "Ubacivanje podataka iz fajlova umesto kucanja: cenovnik sastojaka iz Excela i dnevna prodaja iz kase.",
    steps: [
      "Excel: izaberi „Recepti i sastojci iz Excela“ i preuzmi šablon (XLSX) ili koristi cenovnik dobavljača.",
      "Tabela treba da ima kolone Naziv, JM (jedinica mere), Cena i po želji Dobavljač.",
      "Prevuci fajl (XLSX ili CSV, do 5 MB). Pre uvoza vidiš šta je novo, šta menja cenu i gde je greška. Ništa se ne briše.",
      "Kasa: izaberi „Prodaja iz kase“ i ubaci dnevni izveštaj (CSV ili Excel).",
      "Prvi put upariš artikle iz kase sa receptima. TreuPlate to pamti za sledeći put.",
      "Pregledaj i potvrdi — sastojci se skidaju sa stanja i računa se food cost dana.",
    ],
    linkLabel: "Otvori uvoz",
  },
  {
    id: "smena",
    title: "Smena",
    icon: ClipboardList,
    href: "/shift",
    nav: "smena",
    cook: true,
    summary:
      "Lista pripreme za smenu (mise en place). Šef napravi šablon, ekipa štiklira stavke sa telefona tokom smene.",
    steps: [
      "Šef: klikni „Novi šablon“ i daj mu ime (npr. „Jutarnja priprema“).",
      "Šef: dodaj stavke — naziv (npr. „Iseći luk“), minute koliko traje i po želji grupu (hladna, topla, poslastice).",
      "Na početku smene izaberi šablon. Vidiš napredak „Priprema 5/12“ i šta je ostalo.",
      "Štikliraj stavku kad je gotova; za stavke sa vremenom možeš pokrenuti tajmer.",
      "„Na smeni“ pokazuje ko radi danas po rasporedu, a „Fali za danas“ šta je nisko ili nestalo.",
      "Na kraju klikni „Završi smenu“. Šef tu unosi prodaju iz kase da se skine sa stanja.",
    ],
    tips: ["„Štampaj listu“ ako ekipa radi sa papirom na zidu."],
    planNote: "Free ima 1 šablon, Starter 3 šablona i PDF štampu.",
    linkLabel: "Otvori smenu",
  },
  {
    id: "raspored",
    title: "Raspored",
    icon: CalendarDays,
    href: "/raspored",
    nav: "raspored",
    cook: true,
    summary:
      "Ko radi koju smenu ove nedelje. Šef pravi i objavljuje raspored, a kuvar u „Moje smene“ vidi samo svoje smene.",
    steps: [
      "Šef: klikni „Dodaj zaposlenog“ i upiši ime, ulogu i satnicu.",
      "Šef: u tabeli klikom dodeljuješ smenu po danu — Jutro, Popodne ili Noć.",
      "Šef: „Kopiraj prošlu nedelju“ ako je raspored sličan, pa samo promeni razlike.",
      "Šef: dok nije objavljen, raspored je „Nacrt“ i ekipa ga ne vidi. Klikni „Objavi raspored“.",
      "Šef: „Podeli“ šalje link na raspored; „Pogled zaposlenog“ pokazuje šta vidi kuvar.",
      "Kuvar: u „Moje smene“ vidiš sledeću smenu, sate ove nedelje, slobodne dane i ko radi sa tobom.",
      "Kuvar: „Zatraži slobodan dan“ ili „Zatraži zamenu“ — šef odobrava jednim klikom.",
    ],
    tips: [
      "Upozorenja pokazuju rupe u pokrivenosti i odmor kraći od 11 h između smena. Ne blokiraju objavu.",
      "Trošak rada = satnica × sati; „Rad u prometu“ poredi ga sa prodajom te nedelje.",
    ],
    planNote: "Od Starter paketa. Upozorenja i trošak rada od Pro, zahtevi zaposlenih od Team.",
    linkLabel: "Otvori raspored",
  },
  {
    id: "otpad",
    title: "Otpad",
    icon: Trash2,
    href: "/otpad",
    cook: false,
    summary:
      "Evidencija bačene robe i jela: šta, koliko, zašto i koliko je koštalo. Vidiš gde gubiš novac.",
    steps: [
      "Otvori Otpad sa Table („Otpis“) ili iz kartice otpada.",
      "Izaberi sastojak ili celo jelo, upiši količinu i razlog (istek roka, pokvareno, ostatak, greška ili ostalo).",
      "Cena se računa po trenutnoj nabavnoj ceni i skida se sa stanja.",
      "Na vrhu vidiš ukupan otpad za mesec, najčešće razloge i najskuplje namirnice.",
    ],
    planNote: "Od Starter paketa.",
    linkLabel: "Otvori otpad",
  },
  {
    id: "tim",
    title: "Tim i uloge",
    icon: Users,
    href: "/settings/tim",
    cook: false,
    summary:
      "Pozovi ekipu u svoj lokal. Svako dobija ulogu koja određuje šta vidi i šta sme da menja.",
    steps: [
      "Otvori Podešavanja → Tim i klikni „Pozovi člana“.",
      "Izaberi ulogu i pošalji pozivnicu. Član se registruje preko linka i odmah ulazi u tvoj lokal.",
      "Ulogu možeš kasnije promeniti ili ukloniti člana iz tima.",
    ],
    example: {
      title: "Uloge",
      lines: [
        "Vlasnik — sve, uključujući paket, naplatu i brisanje lokala.",
        "Menadžer — sve osim brisanja lokala.",
        "Šef kuhinje — recepti, magacin, smene i raspored; bez tima i naplate.",
        "Kuvar — Smena, Moje smene, Recepti bez cena i Trebovanje (zahtevi).",
      ],
    },
    planNote: "Broj članova zavisi od paketa.",
    linkLabel: "Otvori tim",
  },
];

export const TUTORIAL_GLOSSARY: GlossaryTerm[] = [
  { term: "Sastojak", definition: "Namirnica koju kupuješ i koristiš u jelima, npr. brašno, meso, ulje." },
  { term: "Jedinica (JM)", definition: "Jedinica mere u kojoj vodiš sastojak: g, kg, ml, l, kom (komad) ili pak (pakovanje)." },
  { term: "Pakovanje", definition: "Ono što kupuješ od dobavljača — džak, gajba, kutija. Upisuješ koliko jedinica ima i koliko košta." },
  { term: "Nabavna cena", definition: "Cena koju plaćaš dobavljaču. Aplikacija je preračunava po jedinici (din/kg, din/l…)." },
  { term: "Škart", definition: "Procenat sastojka koji se baci pri čišćenju i pripremi (ljuska, kosti, koren)." },
  { term: "Stvarna cena", definition: "Cena po jedinici kad se uračuna škart — koliko te zaista košta upotrebljivi deo." },
  { term: "Neto / Bruto", definition: "Neto je količina koja ide u jelo; bruto je koliko moraš da potrošiš sa škartom." },
  { term: "Recept", definition: "Jelo složeno od sastojaka sa količinama, brojem porcija i prodajnom cenom." },
  { term: "Porcija", definition: "Jedna servirana količina jela za gosta." },
  { term: "Trošak porcije", definition: "Koliko te koštaju sastojci za jednu porciju." },
  { term: "Food cost %", definition: "Trošak porcije podeljen sa prodajnom cenom bez PDV-a. Npr. 30 % znači da od 1.000 din, 300 din ode na namirnice." },
  { term: "Ciljni food cost", definition: "Procenat koji želiš da postigneš. Recepti iznad cilja se ističu na Tabli." },
  { term: "Marža", definition: "Deo prodajne cene koji ti ostaje posle troška namirnica." },
  { term: "PDV", definition: "Porez na dodatu vrednost. Food cost se računa od cene bez PDV-a." },
  { term: "Skaler serije", definition: "Preračun količina recepta za drugi broj porcija, sa listom za nabavku zaokruženom na pakovanja." },
  { term: "Normativ", definition: "Dokument za knjigovođu: tačan utrošak svakog sastojka po porciji jela." },
  { term: "Zaliha / Stanje", definition: "Koliko sastojka trenutno imaš u lokalu." },
  { term: "Minimum", definition: "Količina ispod koje treba naručiti. Kad stanje padne ispod, stavka ide u trebovanje." },
  { term: "Dopuna", definition: "Upis robe koja je stigla — povećava stanje." },
  { term: "Otpis", definition: "Upis robe koja je bačena, pokvarena ili izgubljena — smanjuje stanje i ide u otpad." },
  { term: "Inventura", definition: "Brojanje stvarnog stanja i ispravka razlika u aplikaciji." },
  { term: "Trebovanje", definition: "Spisak svega što kuhinji treba do sledeće nabavke, grupisan po dobavljaču." },
  { term: "Zahtev", definition: "Kad kuvar traži namirnicu od šefa kroz trebovanje." },
  { term: "Dobavljač", definition: "Firma ili osoba od koje kupuješ robu." },
  { term: "Narudžbenica", definition: "Porudžbina za jednog dobavljača: nacrt → poslato → primljeno." },
  { term: "Prijem robe", definition: "Potvrda da je narudžbenica stigla. Dopunjuje stanje i ažurira cene." },
  { term: "Uvoz iz kase", definition: "Ubacivanje dnevnog izveštaja prodaje iz kase da se sastojci skinu sa stanja." },
  { term: "Uparivanje", definition: "Povezivanje artikla iz kase sa receptom u TreuPlate. Radi se jednom, posle se pamti." },
  { term: "Smena", definition: "Radni period u kuhinji (jutro, popodne, noć) sa listom pripreme." },
  { term: "Šablon pripreme", definition: "Unapred složen spisak zadataka za smenu koji ekipa štiklira." },
  { term: "Raspored", definition: "Nedeljni plan ko radi koju smenu." },
  { term: "Objava rasporeda", definition: "Dok nije objavljen, raspored je nacrt i ekipa ga ne vidi." },
  { term: "Satnica", definition: "Koliko zaposleni zarađuje po satu — koristi se za trošak rada." },
  { term: "Trošak rada", definition: "Satnica × odrađeni sati za nedelju." },
  { term: "Lokal", definition: "Tvoj restoran ili kuhinja. Sve (sastojci, recepti, tim) pripada lokalu." },
  { term: "Uloga", definition: "Vlasnik, Menadžer, Šef kuhinje ili Kuvar — određuje šta član tima vidi i menja." },
  { term: "Paket", definition: "Free, Starter, Pro, Team ili Business. Katanac 🔒 pored funkcije pokazuje od kog paketa je dostupna." },
];
