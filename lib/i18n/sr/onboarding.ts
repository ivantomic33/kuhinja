export const onboarding = {
  fieldHelp: {
    ariaLabel: "Objašnjenje",
    unit: "Izaberi jedinicu u kojoj kupuješ sastojak, na primer kilogram ili litar.",
    waste: "Deo sastojka koji se baci pri čišćenju ili pripremi. Upiši procenat, na primer 10 za 10 %.",
    price: "Cena koju plaćaš dobavljaču za izabranu jedinicu.",
  },
  checklist: {
    title: "Prvi koraci",
    progress: (done: number, total: number) => `Završeno ${done} od ${total}`,
    dismissAria: "Sakrij prve korake",
    doneSr: "(završeno)",
    todoSr: "(nije završeno)",
    nextLabel: "Sledeće",
    steps: {
      ingredient: {
        title: "Dodaj sastojak",
        hint: "Unesi barem jednu namirnicu koju koristiš u kuhinji.",
      },
      price: {
        title: "Unesi nabavnu cenu",
        hint: "Upiši cenu koju plaćaš dobavljaču za taj sastojak.",
      },
      recipe: {
        title: "Napravi recept",
        hint: "Složi jelo od sastojaka i sačuvaj broj porcija.",
      },
      cost: {
        title: "Pročitaj trošak porcije",
        hint: "Otvori recept i vidi koliko košta jedna porcija.",
      },
    },
  },
  guide: {
    title: "Kako početi sa Foodrino",
    metaTitle: "Kako izračunati trošak porcije u 5 koraka",
    description:
      "Pet kratkih koraka za kuhinju: napravi nalog, unesi sastojke i nabavne cene, sastavi recept, pročitaj trošak porcije, zatim vodi zalihe i smene.",
    eyebrow: "Vodič za početak",
    intro:
      "Foodrino pomaže kuhinji da vodi sastojke, recepte, zalihe i smene. Prati ove korake redom.",
    primaryCta: "Počni besplatno",
    secondaryCta: "Pogledaj pakete",
    stepsTitle: "Pet koraka za početak",
    stepper: {
      progress: (current: number, total: number) => `Korak ${current} od ${total}`,
      done: "Spremno za početak",
      next: "Sledeći korak",
      prev: "Prethodni korak",
    },
    steps: [
      {
        title: "Napravi nalog",
        body: [
          "Otvori registraciju i unesi e-poštu i lozinku.",
          "Posle potvrde ulaziš u svoju kuhinju.",
        ],
        href: "/register",
        linkLabel: "Idi na registraciju",
      },
      {
        title: "Dodaj sastojke",
        body: [
          "Unesi namirnice koje kupuješ.",
          "Za svaku dodaj jedinicu i nabavnu cenu.",
        ],
        href: "/ingredients",
        linkLabel: "Otvori sastojke",
      },
      {
        title: "Napravi recept",
        body: [
          "Složi jelo od sačuvanih sastojaka.",
          "Upiši količine i broj porcija.",
        ],
        href: "/recipes",
        linkLabel: "Otvori recepte",
      },
      {
        title: "Pročitaj trošak porcije",
        body: [
          "U receptu vidiš koliko košta jedna porcija.",
          "Broj se računa iz količina, cena i otpada.",
        ],
        href: "/recipes",
        linkLabel: "Pogledaj trošak porcije",
      },
      {
        title: "Vodi zalihe i smene",
        body: [
          "Prati koliko imaš na stanju i šta treba naručiti.",
          "Šabloni smene pomažu ekipi pre servisa.",
        ],
        href: "/skladiste",
        linkLabel: "Otvori skladište",
      },
    ],
    glossaryTitle: "Kratak rečnik",
    glossaryEyebrow: "danas na tabli",
    glossary: [
      {
        term: "Sastojak",
        definition: "Namirnica koju kupuješ i koristiš u jelima, na primer meso ili brašno.",
      },
      {
        term: "Nabavna cena",
        definition: "Cena koju plaćaš dobavljaču za izabranu jedinicu sastojka.",
      },
      {
        term: "Porcija",
        definition: "Jedna servirana količina jela za gosta.",
      },
      {
        term: "Trošak porcije",
        definition: "Koliko te koštaju sastojci za jednu porciju jela.",
      },
      {
        term: "Otpad",
        definition: "Deo sastojka koji se baci pri čišćenju ili pripremi, izražen u procentima.",
      },
      {
        term: "Skaliranje",
        definition: "Preračun količina u receptu za drugi broj porcija.",
      },
      {
        term: "Zaliha",
        definition: "Količina sastojka koju trenutno imaš na stanju u lokalu.",
      },
      {
        term: "Smena",
        definition: "Radni period u kuhinji sa listom pripreme koju ekipa prati.",
      },
    ],
    faqTitle: "Česta pitanja",
    faqMore: "Više odgovora na",
    faqLink: "stranici čestih pitanja",
  },
} as const;
