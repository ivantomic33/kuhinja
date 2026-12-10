# Plan: ulepšavanje UI-a (po ekranima)

Status: **samo plan, ništa nije menjano.** Svaka nova slika dobija svoju sekciju ispod.
Tokeni i pravila: [DESIGN.md](../../DESIGN.md), [app/globals.css](../../app/globals.css).

---

## 0. Zajedničko (važi za sve ekrane)

| # | Problem | Predlog | Fajlovi |
|---|---|---|---|
| G1 | Tri različita stila "zatvorive kartice": tutorijal (`tp-upsell`), checklist (`BentoCard`), install hint (goli `div`). Izgleda kao gomila banera. | Jedna `Notice` komponenta (ikona, naslov, tekst, opcioni CTA, X). Ista visina, radijus, padding, ista ikona-pločica. | `components/tutorial/TutorialPromo.tsx`, `components/pwa/InstallHint.tsx`, novo `components/ui/Notice.tsx` |
| G2 | "Dodaj na početni ekran" se pojavljuje na različitim mestima (ispod table, iznad zaglavlja Podrške, širom celog ekrana). | Prikazati ga samo na Tabli, u istoj zoni kao ostala obaveštenja. Dodati pravo dugme "Instaliraj" (`beforeinstallprompt`), na iOS kratko uputstvo "Podeli → Dodaj na početni ekran". | `components/pwa/InstallHint.tsx`, mesto gde se montira u layoutu |
| G3 | Primarna dugmad nisu ista: narandžasta na Tabli, bela na Podršci. | Svuda primarna akcija = `--accent` sa `--accent-ink`, sekundarna = `surface-2` + border. | `components/support/support-workspace.css` |
| G4 | Puno teksta 12–13 px u sivoj boji (Podrška, desni panel). | Telo 14 px po DESIGN.md, pomoćni tekst `--text-2`, ne `--text-3` za bitne rečenice. | CSS po ekranu |

---

## 1. Tabla (prvi ulazak, 0/4 koraka)

Slika 1. Fajlovi: `components/dashboard/DashboardClient.tsx` (`TablaHero`), `components/dashboard/FirstRunChecklist.tsx`, `components/tutorial/TutorialPromo.tsx`, `components/pwa/InstallHint.tsx`, CSS modul table.

### Problemi
1. **Četiri kartice jedna ispod druge** (tutorijal, hero, prvi koraci, install hint). Nema hijerarhije, korisnik ne zna gde da krene.
2. **Konfliktni pozivi na akciju**: hero kaže "Novi recept" (narandžasto, primarno), a checklist kaže da je sledeći korak "Dodaj sastojak". Recept bez sastojka ne može da se napravi.
3. **Podnaslov "dix" ispod "Dobro jutro, dix"**: naziv lokala je isti kao ime, pa se ponavlja bez informacije.
4. Hero je visok, a leva strana ispod naslova je prazna.
5. Checklist je razvučen na 1280 px: tekst levo, strelica skroz desno, sredina prazna.
6. Vertikalna linija između koraka prolazi kroz donju ivicu aktivne kartice (koraka 1).
7. Neaktivni koraci (2–4) izgledaju kao običan tekst. Ne vidi se da su klikabilni, a nema ni procene trajanja.

### Predlog
1. **Spojiti tutorijal u checklist.** U zaglavlju "Prvi koraci" dodati sekundarni link "Otvori tutorijal (10 min)". Sama `TutorialPromo` kartica se ne prikazuje dok je checklist vidljiv. Tako ostaju hero i jedna kartica.
2. **Primarna akcija u heroju prati sledeći korak** dok traje setup: 0 sastojaka → "Dodaj sastojak", nema cene → "Unesi cenu", nema recepta → "Novi recept". Ostale tri pločice ostaju sekundarne.
3. **Podnaslov**: sakriti `lead` kada je jednak imenu (`venueName === firstName`). U setup modu umesto njega kratka rečenica: "Još 4 koraka do prvog troška porcije."
4. **Hero niži u setup modu**: manji vertikalni padding, pločice brzih akcija u jednom redu (4 × 1) na ≥1100 px, umesto 2 × 2.
5. **Checklist na desktopu u dve kolone**: levo lista koraka (max ~640 px), desno mali pregled "ovako izgleda rezultat" (statična kartica: recept → trošak porcije, npr. "Ćevapi 10 kom · 312,40 RSD"). Na mobilnom ostaje jedna kolona.
6. Popraviti konektor: `top` računati od dna kruga plus razmak, ili ga staviti iza kartice (`z-index`) sa prekidom oko aktivnog reda.
7. Neaktivni koraci: suptilan border `--border` umesto providnog, strelica uvek vidljiva u `--text-3`, mala oznaka trajanja ("~1 min") desno.
8. Install hint (G2) ide ispod checklista kao `Notice`, ili se uopšte ne prikazuje dok setup nije gotov. **Preporuka: ne prikazivati** do 4/4.

### Provera
- Nalog sa 0 sastojaka: jedna kartica ispod heroja, primarno dugme "Dodaj sastojak".
- Posle unosa sastojka primarno prelazi na "Unesi nabavnu cenu", a prsten pokazuje 1/4.
- 375 px: ništa ne izlazi iz ekrana, ciljevi dodira su ≥44 px.

---

## 2. Podešavanja → Tim → Timski čet

Slika 2. Fajlovi: `components/workspace/TeamChat.tsx`, `components/workspace/team-chat.css`, `app/(app)/settings/tim/page.tsx`.

### Problemi
1. **Beli iPhone okvir na tamnoj stranici.** Izgleda kao marketinški mockup, a ne kao deo aplikacije. Jedini beli blok u celom app-u.
2. Blok je visok ~800 px, a levo stoji samo naslov sekcije. Ostatak kolone je prazan.
3. "Dynamic island", siva gradijent-avatar "MK" i "1 član" su dekoracija bez funkcije.
4. Prazno stanje je jedna siva rečenica pri vrhu, a ispod je ogromna bela površina.
5. **Sa 1 članom čet nema smisla**, a nema poziva da se doda kolega.
6. Dugme za slanje se ne vidi dok je polje prazno, pa composer izgleda kao goli input.

### Predlog
1. **Ukloniti telefon-okvir na desktopu.** Čet je obična tamna kartica (`--surface`, `--border`, `--radius-lg`) preko cele desne kolone: zaglavlje, log, composer. Boje mehurića: svoji `--accent` sa `--accent-ink`, tuđi `--surface-2` sa `--text`. Ostaviti iMessage oblik mehurića i repiće, ali u tamnim tokenima.
2. **Visina** ~520 px (`min(520px, 70vh)`), log skroluje unutra.
3. Zaglavlje: avatari članova (ili inicijali na `--accent-soft`), naziv lokala, "1 član · Pozovi kolegu" link ka formi za poziv iznad. Island ukloniti.
4. **Prazno stanje** vertikalno centrirano: ikona (`MessagesSquare`), naslov "Još nema poruka", tekst, plus 2–3 predloga-čipa koji popune polje ("Dobro jutro, tim 👋", "Ne zaboravite trebovanje do 10h"). Čip samo upisuje tekst, ne šalje.
5. **Solo stanje** (`count === 1`): u praznom stanju glavni CTA je "Pozovi kolegu" (skrol ili fokus na formu za poziv u `TeamSettingsClient`).
6. Dugme za slanje uvek vidljivo, `disabled` dok je prazno.
7. Opciono, za kasnije: čet ne pripada podešavanjima. Bolje mu je mesto u bočnoj navigaciji ili u fioci (drawer) iz zaglavlja. **Nije deo ovog plana** dok ne potvrdiš.

### Provera
- Tamna tema bez belih površina, kontrast mehurića ≥4.5:1.
- Poruka stiže uživo (Realtime ostaje netaknut, menja se samo izgled).
- 375 px: kartica preko cele širine, composer iznad donje navigacije.

---

## 3. Podrška (novi tiket, bez razgovora)

Slika 3. Fajlovi: `components/support/SupportWorkspace.tsx`, `components/support/TicketForms.tsx`, `components/support/support-workspace.css`, `app/(app)/podrska/page.tsx`.

### Problemi
1. **Tri kolone na širokom ekranu, a formular je uska traka (~510 px) u sredini.** Levo i desno je ogroman prazan prostor.
2. Leva kolona "Razgovori" je prazna (samo "Još nema razgovora"), a zauzima mesto.
3. **Duplirani sadržaj**: "Česta pitanja" stoji i u zaglavlju i u desnom panelu, a "Šta da napišeš" i kao panel i kao `<details>` u formi.
4. Primarna dugmad ("Novi tiket", "Pošalji tiket") su bela, a svuda drugde je primarno narandžasto (G3).
5. Zaglavlje "Podrška | Razgovori sa Foodrino timom" je sitno i ne liči na naslove drugih stranica.
6. Install hint je zalepljen iznad zaglavlja preko cele širine (G2).
7. Napomena o limitu ("Najviše 5 novih tiketa u 2 sata") stoji pored glavnog dugmeta i deluje kao upozorenje, iako korisnik nije blizu limita.
8. Saveti (gde, koraci, očekivano) su odvojeni od polja u koje se piše.

### Predlog
1. **Bez razgovora = bez leve kolone.** Kad je `rows.length === 0`, formular je centrirana kartica (max ~720 px) sa savetima desno od nje na ≥1280 px, ili ispod na užim ekranima. Kad postoji bar jedan tiket, vraća se raspored u tri kolone.
2. **Saveti postaju akcija**: dugme "Ubaci šablon" iznad opisa upisuje u textarea strukturu `Gde: … / Koraci: … / Očekivano: … / Desilo se: …`. Panel "Šta da napišeš" tada ostaje samo kao kratak tekst, bez dupliranja u `<details>`.
3. "Česta pitanja" ostaje samo u zaglavlju.
4. Dugmad: "Pošalji tiket" i "Novi tiket" na `--accent` (G3).
5. Zaglavlje stranice: naslov 24–28 px po DESIGN.md, podnaslov `--text-2` 14 px.
6. Limit tiketa prikazati samo kad su ostala ≤2 slobodna mesta, ili kao `title` na dugmetu. Dok nije blizu, ne prikazivati.
7. Ispod dugmeta red poverenja: "Odgovor stiže ovde i na mejl." **Vreme odgovora (npr. "obično za par sati") ubaciti samo ako je tačno.** Treba tvoja potvrda.
8. Placeholder u naslovu i opisu konkretniji: "npr. Cena porcije se ne menja posle izmene sastojka".

### Provera
- Nalog bez tiketa: jedna kolona, centrirana, nema prazne leve kolone.
- Nalog sa tiketima: raspored u tri kolone kao do sada, ništa se ne lomi.
- "Ubaci šablon" ne briše tekst koji je već upisan (dodaje ga ispod).
- 375 px i 2000 px širine.

---

## Redosled rada (kad kreneš)

1. G1 `Notice` + G3 boje dugmadi (sitno, a otključava sve ostalo).
2. Tabla (najveći uticaj na nove korisnike).
3. Podrška.
4. Timski čet.

Svaki ekran posebno: izmena, provera u pregledaču (desktop + 375 px), screenshot.

## Otvorena pitanja
- Install hint: potpuno sakriti dok setup nije 4/4? (preporuka: da)
- Timski čet: ostaje u podešavanjima ili dobija svoje mesto u navigaciji?
- Podrška: da li postoji realno vreme odgovora koje smemo da napišemo?

---

<!-- Nove slike: dodaj sekciju "## 4. …" iznad "Redosled rada". -->
