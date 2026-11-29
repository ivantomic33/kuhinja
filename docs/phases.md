# TreuPlate: plan izrade po fazama

Podela izvornog prompta (landing, Paketi, 5 planova, Uvoz iz kase, Normativi) na faze koje
agent može da završi jednu po jednu.

**Datum:** 28.11.2026.

## Kako je dokument podeljen

Izvorni prompt ima 883 reda, 13 odeljaka i 22 otvorena pitanja. Ceo posao u jednoj sesiji bio bi prevelik i teško proverljiv. Zato je podeljen na **14 faza (0–13)**.

Svaka faza:

- je jedna sesija rada agenta
- završava se zelenim testovima
- može da bude zaseban commit ili PR

Redosled je određen zavisnostima:

- faza 1 (baza) mora pre faze 2 (kod)
- uvoz (9–11) mora posle navigacije i lock ekrana (8)

## Pravila koja važe u svakoj fazi

- **Ažuriranje postojeće aplikacije, ne ponovna izgradnja.** Next.js 15, Tailwind 4 tokeni, Supabase, Paddle i Vitest ostaju.
- **Samo pnpm.** Nova zavisnost se ne dodaje bez obrazloženja u PR-u.
- **Ne uvode se nove boje.** Koriste se postojeći tokeni iz `app/globals.css`.
- **Marketing tekst** ide u `lib/i18n/sr.ts`. Novi ekrani koriste `lib/i18n/pos-import.ts` i `lib/i18n/normativi.ts`.
- **Ništa iz mockup-a se ne šalje:** „Primer“ oznaka, demo bar, sample podaci (Kafana Primer, PIB 100000000…) i `?paddle=off`, `?plan=`, `?step=` prekidači.
- **Srpski tekst je tačan, znak po znak, sa „ti“ oblikom.** Nema „vi“. Iznosi: `1.990` (tačka za hiljade), `0,50` (zarez za decimale).

## Pregled faza

| # | Faza | Obuhvat (§ u izvornom promptu) | Veličina | Zavisi od | Status |
|---|------|--------------------------------|----------|-----------|--------|
| 0 | Priprema i odluke | §0, §2, §12 | S | – | urađeno |
| 1 | Model paketa u bazi | §6.1, §6.2, §6.4 | L | 0 | urađeno (PR beleške) |
| 2 | Entitlements, Paddle i cene | §3.3, §6.1–6.3 | L | 1 | urađeno (PR beleške) |
| 3 | Pilot program | §6.5 | S | 1, 2 | urađeno |
| 4 | Zajedničke marketing komponente | §3.1, §3.2 | M | 2 | urađeno |
| 5 | Početna stranica (`/`) | §4, §10 (landing testovi) | L | 4 | urađeno |
| 6 | `/premium`: hero, kartice, fallback | §5.1–5.3, §5.6 | M | 4 | urađeno |
| 7 | `/premium`: tabela poređenja | §5.4, §5.5 | M | 6 | urađeno |
| 8 | Navigacija, rute i lock ekrani | §7.0, §7.1, §8.1 | S | 2 | urađeno |
| 9 | Uvoz iz kase: unos i parsiranje | §7.2, §7.5 | L | 8 | urađeno |
| 10 | Uvoz iz kase: uparivanje i pregled | §7.3, §7.4 (bez baze) | L | 9 | urađeno |
| 11 | Uvoz iz kase: baza, potvrda, poništavanje | §7.4 (perzistencija), §6.4 | L | 1, 10 | urađeno |
| 12 | Normativi za knjigovođu | §8, §6.4 (`recipe_sales`) | L | 11 | urađeno |
| 13 | Završna provera, dokumentacija, PR | §9, §10, §11, §12 | M | sve | u toku |

**Veličina:** S = jedna sesija, M = jedna do dve, L = dve do tri. Ako agent ne završi L fazu, podeli je na dve (npr. 9a i 9b).

## Detalji po fazama

### 0 — Priprema i odluke

- Zaključati odgovore na otvorena pitanja iz izvornog prompta (§0, §2, §12).
- Upisati odluke u `docs/decisions.md` (ili PR beleške) pre izmene šeme.
- Postojeće podrazumevane odluke iz faza 1/2:
  - alergeni: Starter+
  - Business: hard limit 25 mesta
  - POS uvoz i normativi: Pro+
  - Business: neograničen broj lokacija; ostali planovi: 1

### 1 — Model paketa u bazi

- Kanonski planovi: `free` / `starter` / `pro` / `team` / `business`.
- Migracija + SQL regresioni testovi; legacy `advanced` → `business`.
- Beleške: `docs/plans-team-business-pr.md`, `docs/superpowers/plans/2026-11-29-plans-team-business.md`.
- Blokator u ovom checkout-u: nema lokalnog Supabase CLI/Docker stack-a za `supabase test db` / `pnpm db:types`.

### 2 — Entitlements, Paddle i cene

- Matrica limita i feature flagova u aplikaciji; Paddle price ID-jevi i normalizacija.
- List cene (RSD): Starter 990 / 9.900, Pro 1.990 / 19.900, Team 3.990 / 39.900, Business 5.990 / 59.900.
- Beleške: `docs/canonical-billing-pr.md`, `docs/superpowers/plans/2026-11-29-canonical-billing.md`.

### 3 — Pilot program

- `pilot_access` + `profiles.pilot_requested_at` (`supabase/migrations/20261128_pilot_access.sql`).
- Landing CTA i `?pilot=1` samo beleže zahtev (bez auto-grant).
- Plaćeni paket uvek pobjeđuje pilot.
- Testovi u `tests/billing/pilot.test.ts` treba da budu stvarni (ne placeholder `expect(true)`).

### 4 — Zajedničke marketing komponente

- Deljeni header, kartice planova, reveal, CTA, tokeni — bez mockup demo bara i sample PIB-a.
- Izvor copy-ja: `lib/i18n/sr.ts`.

### 5 — Početna stranica (`/`)

- Server render u `app/(marketing)/page.tsx`.
- Sekcije: hero, problem, moduli, koraci, showcase, pilot, pricing teaser, FAQ, final CTA.
- Landing contract testovi u `tests/landing/`.

### 6 — `/premium`: hero, kartice, fallback

- Hero, period toggle, plan kartice, guest/auth fallback.
- Bez `?paddle=off` / `?plan=` mock prekidača u produkcijskom kodu.

### 7 — `/premium`: tabela poređenja

- `components/billing/PlanCompare.tsx` + `lib/billing/compare.ts`.
- Desktop tabela + mobilni prikaz; sidro `#poredjenje`.

### 8 — Navigacija, rute i lock ekrani

- Rute i nav stavke za Uvoz iz kase i Normative.
- Lock ekran kada plan nema `posImport` / `accountingNorms` (Pro+).
- Zavisi od entitlements iz faze 2.

### 9 — Uvoz iz kase: unos i parsiranje

- UI unosa + parser (fajl/tekst iz kase).
- i18n: `lib/i18n/pos-import.ts`.
- Bez perzistencije u ovoj fazi.

### 10 — Uvoz iz kase: uparivanje i pregled

- Matching sa sastojcima/receptima, review koraci.
- Još uvek bez finalnog upisa u bazu (§7.4 bez perzistencije).

### 11 — Uvoz iz kase: baza, potvrda, poništavanje

- Perzistencija, potvrda uvoza, undo/poništavanje.
- Veza na paket model (§6.4) i Pro+ entitlement.

### 12 — Normativi za knjigovođu

- Ekrani i izvoz normativa; `recipe_sales` gde je predviđeno.
- i18n: `lib/i18n/normativi.ts`.
- Pro+ lock iz faze 8.

### 13 — Završna provera, dokumentacija, PR

- E2E/regresija, copy audit (ti oblik, iznosi), uklanjanje mockup ostataka.
- Paddle sandbox handoff, ažuriranje `docs/billing.md` / README.
- Jedan ili više PR-ova sa zelenim CI.

## Redosled rada za agenta

1. Pročitaj ovaj fajl i PR beleške za već urađene faze (1–2).
2. Uzmi **prvu fazu sa statusom „nije početo“ ili „delimično/u toku“** čije su zavisnosti zadovoljene.
3. Ne mešaj nevezane faze u istom PR-u (izuzev 13).
4. Na kraju faze: zeleni relevantni testovi, kratke PR beleške, ažuriraj kolonu **Status** ovde.

## Povezani dokumenti

- `docs/decisions.md` — produktne/tehničke odluke
- `docs/billing.md` — Paddle operativni vodič
- `docs/landing.md` — početna strana
- `docs/plans-team-business-pr.md` — faza 1
- `docs/canonical-billing-pr.md` — faza 2
- `DESIGN.md` / `app/globals.css` — tokeni (bez novih boja)
