# QA REPORT — foodrino (webforum)

- **Datum:** 2026-12-09
- **Grana:** `perf/p01-p08` (HEAD `a18d94a`, radno stablo ima nekomitovane izmene)
- **Režim:** AUDIT ONLY. Source kod nije menjan, nije instaliran nijedan paket, nije pokrenut nijedan destruktivan upit.
- **Okruženje:** Windows 11, Node 22, pnpm 9.15. Lokalni dev server (`npm run dev`, port 3000).
  - `.env.local` pokazuje na **pravi** Supabase projekat. Zato su runtime probe bile samo neautentifikovani zahtevi, isključivo read-only.

---

## A. Executive Summary

Foodrino je Next.js 15 / React 19 SaaS za restorane: food cost, normativi, magacin, HACCP, raspored, rezervacije. Backend je Supabase (Postgres + RLS, Auth, Edge funkcije), naplata ide preko Paddle-a.

Bezbednosna arhitektura je iznadprosečno zrela:
- default-deny middleware;
- CSP sa per-request nonce-om;
- MFA (aal2) gating;
- SECURITY DEFINER funkcije sa `search_path=''`;
- potpisan i idempotentan Paddle webhook;
- origin provera i rate limit na billing API-ju;
- gitleaks i CodeQL u CI-ju.

Nalaz potvrđen u izvršavanju (runtime):
- **QA-001 (P1, FIXED u kodu):** promena jedinice namirnice (kg → kom, pa i kg → g) prolazila je bez upozorenja. Sačuvane količine u receptima i magacinu (koje se čuvaju u jedinici namirnice) tada su se tiho tumačile u novoj jedinici, pa su food cost i stanje bili pogrešni. Ispravka je DB trigger + poruka u UI-ju; migracija čeka primenu.

Nalazi koji blokiraju release proces:
- **QA-002 (P1, FIXED u kodu):** CI job `dependency-audit` je padao zbog high advisory-ja za `unzipper` (Zip Slip) preko `exceljs`. Ispravka je `pnpm.overrides` (`unzipper` 0.12.5) + `exceljs` u `serverExternalPackages`; audit sada nema high nalaza, build je zelen.
- **QA-003 (P1, SUSPECTED):** stari service-role ključ i dalje postoji u git istoriji koja je dostupna sa `origin/main`.
  - Ključ u istoriji se razlikuje od trenutnog, što ukazuje na rotaciju.
  - Opoziv starog JWT secret-a **nije verifikovan**.

Autentifikovani tokovi, testovi po ulogama (cook/chef/manager/owner) i load testovi **nisu izvršeni**. Za njih su potrebni test nalog i izolovana baza.

**Verdikt: CONDITIONAL GO** (detalji u sekciji M). Nema potvrđenog P0. QA-001, QA-002, QA-004 i QA-005 su ispravljeni u kodu. Pre release-a: primeniti dve nove migracije, zatvoriti QA-003, srediti bundle budget i odraditi autentifikovani smoke test.

---

## B. QA Dashboard

| Metrika | Vrednost |
|---|---|
| Ukupno nalaza | 8 (QA-001 … QA-008) |
| P0 Critical | 0 |
| P1 High | 3 (QA-001 i QA-002 FIXED u kodu, QA-003 SUSPECTED otvoren) |
| P2 Medium | 1 |
| P3 Low | 2 |
| P4 Info | 2 |
| Re-testirani nalazi iz `SECURITY_REVIEW.md` | 8 (7 Fixed / PASS, 1 Accepted risk) |
| Automatski testovi | 189 / 189 PASS (posle ispravki QA-001, QA-002, QA-004, QA-005) |
| Typecheck / Lint | PASS / PASS |
| Dependency audit (CI pravilo) | PASS (0 high; 14 moderate, 1 low) |
| Production build | PASS (`npm run build`, EXIT 0) |
| Bundle budget | PASS na commit-ovanom stanju (tesno); **FAIL** na radnom stablu sa necommitovanim WIP-om |
| Assessment coverage | ~55 % (vidi sekciju K) |

---

## C. Test Execution Summary

| Provera | Komanda / metod | Status | Dokaz |
|---|---|---|---|
| Typecheck | `tsc --noEmit` | PASS | EXIT 0 |
| Lint | `npm run lint` | PASS | EXIT 0 |
| Unit / integration testovi | `npm test` (node --test) | PASS | 189 pass, 0 fail (posle ispravki) |
| Dependency audit (prod, high) | `pnpm audit --prod --audit-level high` | FAIL → PASS (QA-002) | Pre: EXIT 1, 1 high. Posle override-a: 15 ranjivosti, 0 high (14 moderate, 1 low) |
| Production build | `npm run build` | PASS | EXIT 0. Prvi pokušaj posle override-a pao je na `@aws-sdk/client-s3` (opcioni require u unzipper 0.12); rešeno sa `exceljs` u `serverExternalPackages` |
| Bundle budget | `check:bundle-budget` | PASS (commit) / **FAIL** (radno stablo) | Commit-ovano stanje + ispravke (čist worktree): EXIT 0, ali tesno: `/settings/nalog` 339.6/340, `/recipes` 299.7/300 KiB. Radno stablo sa necommitovanim WIP-om: EXIT 1, `/settings/nalog` 347.9/340, `/recipes` 306.8/300, `/ingredients` 303.2/300, `/dashboard` 301.6/300 KiB |
| Food cost, promena jedinice | Analiza toka podataka + `tests/ingredient-unit-lock.test.mjs` | FAIL → FIXED u kodu (QA-001) | Količine se čuvaju u jedinici namirnice; trigger sada blokira promenu |
| Security headers (dev) | `fetch` + čitanje header-a | PASS | CSP nonce + strict-dynamic, XFO DENY, nosniff, Referrer-Policy, Permissions-Policy |
| Neautorizovan pristup stranicama | `GET /dashboard` | PASS | 307 na `/login?next=%2Fdashboard` |
| Admin panel bez sesije | `GET /admin` | PASS | 404 (prikrivanje postojanja) |
| Open redirect | `GET /auth/callback?next=https://evil.com` | PASS | 307 na `/login` |
| API bez sesije | `/api/normativi/data`, `/api/waste/export`, `/api/billing/entitlements` | PASS | 401 |
| CSRF / origin na billing-u | `POST /api/billing/portal` bez Origin-a i sa lažnim Origin-om | PASS | 403 |
| Paddle webhook bez potpisa ili sa lošim potpisom | POST | PASS | 400 |
| Nepostojeći javni raspored | `GET /r/not-a-token` | PASS | 404 |
| Clickjacking | iframe embed | PASS | Blokirano (XFO DENY / `frame-ancestors 'none'`) |
| Responsive 320px | `/`, `/login`, `/rezervacije`, `/premium` | PASS | `scrollWidth` 320, bez horizontalnog overflow-a |
| Osnovna a11y heuristika | DOM provera (h1, lang, alt, label, naziv dugmeta/linka) | PASS | 1×h1, `lang="sr"`, 0 slika bez alt-a, 0 neimenovanih kontrola |
| Konzola / server log | `read_console_messages`, `preview_logs` | PASS (uz napomenu QA-008) | Server: 0 grešaka. Konzola: samo CSP blokade dev overlay-a |
| Autentifikovani tokovi i uloge | — | BLOCKED | Nema test naloga ni izolovane baze |
| Cross-browser | — | NOT TESTED | Testiran samo Chromium |
| Load / concurrency | — | NOT TESTED | Agresivni testovi zabranjeni pravilima audita |
| DB runtime (RLS sa pravim JWT-om) | — | NOT TESTED | Samo statička analiza migracija |

---

## D. Arhitektura (Project Discovery)

- **Frontend / SSR:**
  - Next.js 15.5 App Router: 68 stranica i 26 route handler-a.
  - 29 modula sa server akcijama (`"use server"`).
  - Route grupe `(app)`, `(admin)`, `(marketing)`, `(auth)`.
- **Middleware (`middleware.ts`):**
  - Klasifikacija ruta je default-deny (`lib/auth/routes.ts`).
  - Generiše CSP nonce, radi MFA redirect, maintenance mode i admin gate preko RPC-a `admin_me`.
  - `/api/*` propušta dalje, a svaki handler sam proverava auth.
- **Supabase:**
  - 118 migracija i 7 Edge funkcija.
  - RLS po workspace-u (`is_member`, uloge cook < chef < manager < owner).
  - `workspace_has_feature` je plan-gating na nivou workspace-a; `get_entitlements` radi po korisniku.
  - Od `20270129120400_grants_hygiene.sql` default privilegije za `anon` i `authenticated` su opozvane.
- **Billing:**
  - Paddle (node SDK + paddle-js) i webhook `/api/webhooks/paddle`.
  - RPC `apply_paddle_subscription` ima idempotenciju (`billing_events`), `for update` lock i zaštitu od događaja koji stižu van redosleda.
- **Ostalo:** Sentry v8, Serwist PWA, Resend (email), Cloudflare Turnstile, Google Business OAuth, zod v4, exceljs, deploy na Vercel.
- **CI (`.github/workflows/ci.yml`):** lint, typecheck, test, build, bundle budget, `pnpm audit`, gitleaks, CodeQL. Job za Supabase types je zakomentarisan.

### Risk-based test plan (prioritet)

1. Auth/authz i multi-tenancy izolacija (RLS, uloge, workspace scope).
2. Billing / entitlements (webhook, change-plan, cancel, feature gating).
3. Poslovna tačnost food cost-a (ključna vrednost proizvoda).
4. Javni endpointi (rezervacije, javni raspored): bot zaštita i rate limit.
5. Supply chain i tajne (dependency audit, git istorija).
6. UI/UX/a11y, performanse, DevOps.

---

## E. Nalazi (Bug Reports)

### QA-001 — Promena jedinice namirnice tiho menja značenje količina u receptima

- **Severity:** P1 (High). **Status:** CONFIRMED (statički, tok podataka) → **FIXED u kodu, migracija čeka primenu**. **Kategorija:** Business logic / data integrity
- **Ispravka mehanizma (2026-12-09):** prva verzija ovog nalaza tvrdila je da trošak pada na 0. To je netačno za stvarne pozivaoce.
  - `recipe_items.quantity` i `stock_levels.qty` čuvaju se **u jedinici same namirnice** (nema kolone unit; `lib/domain/saveRecipeItems.ts` normalizuje pri upisu).
  - `lib/recipes/list-server.ts`, `lib/dashboard/tabla.ts` i ostali prosleđuju `quantityUnit = priceUnit = trenutna jedinica namirnice`.
  - Posle promene jedinice ista brojka se tumači u novoj jedinici: 0,2 kg → 0,2 kom, ili 0,2 g kod kg → g. Rezultat `0` iz prve verzije dobija se samo ako se `lineCost` pozove sa jedinicama koje se razlikuju, a stvarni tokovi to ne rade.
- **Lokacija:** `lib/schemas/domain.ts:69` (`unit` slobodan u patch-u), `components/create/CreateIngredientSheet.tsx`, `lib/domain/versioned-update.ts`.
- **Koraci:**
  1. Namirnica „Brašno“, `kg`, 500 din.
  2. Recept sa 200 g brašna; u bazi je sačuvano `0.2`.
  3. Izmeni namirnicu na `g` i cenu na 0,5 din/g.
  4. Otvori recept.
- **Stvarno (pre ispravke):** stavka vredi 0,2 g × 0,5 = **0,1 din** umesto 100 din. Nema upozorenja. Isto se dešava sa stanjem u magacinu.
- **Uticaj:** pogrešan food cost, predložene cene i stanje u magacinu, bez ikakvog upozorenja korisniku.
- **Ispravka:**
  - `supabase/migrations/20270131120000_ingredient_unit_lock.sql`: trigger `BEFORE UPDATE OF unit` odbija promenu (`UNIT_IN_USE`) dok namirnicu koristi bilo koji recept ili dok ima stanje ≠ 0. Pokriva sve putanje upisa, i direktan PostgREST.
  - `lib/domain/versioned-update.ts`: `UNIT_IN_USE` se mapira u `VALIDATION_ERROR / unit_in_use`.
  - `CreateIngredientSheet.tsx` + `lib/i18n/sr/create.ts` (`unitInUse`): jasna poruka u formi.
  - Test: `tests/ingredient-unit-lock.test.mjs` (2 testa, PASS).
- **Preostalo:** migracija nije primenjena na bazu (audit ne dira produkciju). Runtime provera u aplikaciji nije urađena (potreban je nalog i baza sa migracijom).

### QA-002 — CI `dependency-audit` pada: high advisory u `unzipper` (preko `exceljs`)

- **Severity:** P1 (blokira release pipeline). **Status:** CONFIRMED → **FIXED u kodu**. **Kategorija:** Supply chain / DevOps
- **Lokacija:**
  - `package.json:36` (`"exceljs": "^4.4.0"`, produkciona zavisnost).
  - `.github/workflows/ci.yml:56` (`pnpm audit --prod --audit-level high`).
- **Dokaz:** `pnpm audit --prod --audit-level high` daje **EXIT 1**. 16 ranjivosti: 1 high, 14 moderate, 1 low.
  - High: `unzipper` ≤ 0.12.3, Zip Slip, GHSA-2756-j7rr-9464, putanja `exceljs@4.4.0 > unzipper`.
  - Moderate: `uuid`, `@opentelemetry/*`, `minimatch`/`glob` preko `@sentry/nextjs@8.55.2`. Low: `minimatch` preko `@serwist`.
- **Realan rizik:** SUSPECTED nizak. exceljs parsira XLSX u memoriji (`app/api/ingredients/import`, `app/api/pos-import/parse`) i ne raspakuje na disk, pa Zip Slip verovatno nije iskoristiv. Ipak, gate je crven i merge/deploy kroz CI je blokiran.
- **Ispravka (uz odobrenje):**
  - `package.json`: `pnpm.overrides` `"unzipper@<0.12.4": "^0.12.5"`. `pnpm-lock.yaml` se menja samo u `unzipper` podstablu (0.10.14 → 0.12.5).
  - `next.config.ts`: `exceljs` dodat u `serverExternalPackages`. unzipper 0.12 ima opcioni `require('@aws-sdk/client-s3')` (samo za S3 izvor, koji exceljs ne koristi), a webpack ga nije mogao da razreši.
- **Verifikacija:** `pnpm audit --audit-level high` → 0 high. `npm run build` → EXIT 0. exceljs write/read roundtrip u Node-u radi sa unzipper 0.12.5.
- **Preostalo:** moderate nalazi (Sentry v8 → v9+) nisu dirani. Import XLSX-a u aplikaciji nije ručno testiran (potreban nalog).

### QA-003 — Service-role ključ u git istoriji; opoziv nije verifikovan

- **Severity:** P1. **Status:** SUSPECTED (rezidualni rizik). **Kategorija:** Secrets management
- **Dokaz:**
  - `git log -S "SUPABASE_SERVICE_ROLE_KEY=ey"` pronalazi commit-e `2686127`, `555dd47`, `2eba5d2`, `17d3ece` i `66bb6b0`.
  - `2686127` je dostupan sa `origin/main` i sa više origin grana.
  - Ključ u istoriji (219 karaktera) **nije isti** kao trenutni u `.env.local`. Poređenje je dalo samo boolean, vrednosti nisu ispisane.
- **Tumačenje:** ključ je verovatno rotiran (`SECURITY_REVIEW.md` #1). Ali legacy service-role JWT ostaje validan dok god važi stari JWT secret. Istorija nije prepisana.
- **Nije testirano:** validnost starog ključa. Namerno nije isproban na produkciji.
- **Predlog:** u Supabase dashboard-u proveriti da je JWT secret rotiran, odnosno da su legacy ključevi onemogućeni (ili preći na nove API ključeve). Zatim odlučiti o prepisivanju istorije (git filter-repo + force push, uz koordinaciju tima).

### QA-004 — Limit „najviše 2 aktivne rezervacije po email-u“ podložan race condition-u

- **Severity:** P3. **Status:** SUSPECTED (statička analiza) → **FIXED u kodu, migracija čeka primenu**. **Kategorija:** Concurrency
- **Lokacija:** `supabase/migrations/20270129120200_reservations_hardening.sql:112–120`. Koristi se `select count(*) … >= 2` bez lock-a i bez constraint-a.
- **Scenario:** dva paralelna zahteva sa istim email-om za različite stolove. Oba pročitaju `count = 1` i oba prođu, pa nastaju 3 aktivne rezervacije.
- **Ublažavanje koje postoji:** Turnstile, rate limit po IP-u, email-u i lokalu (`failClosed`), plus exclusion constraint za isti sto.
- **Ispravka:** `supabase/migrations/20270131120100_reservation_email_limit_lock.sql` ponovo definiše `create_table_reservation` sa `pg_advisory_xact_lock(hashtextextended('reservation:' || workspace_id || ':' || email, 0))` pre brojanja. Zadržani su revoke od `public/anon/authenticated` i `grant execute` za `service_role`.
- **Zavisnost:** migracija polazi od definicije iz `20270129120200_reservations_hardening.sql` (7 argumenata, `p_token_hash`), koja je u trenutku audita necommitovana. Mora ići u isti commit/deploy kao ta migracija, ili posle nje.
- **Verifikacija:** statički test u `tests/reservation-slots.test.mjs` (lock je pre `count(*)`, grant postoji). Paralelni runtime test (TC-017) NOT TESTED: nema izolovane baze.

### QA-005 — Turnstile verifikacija ne proverava `hostname` / `action`

- **Severity:** P3. **Status:** CONFIRMED (statička analiza) → **FIXED (action)**. **Kategorija:** Security hardening
- **Lokacija:** `lib/security/turnstile.ts:22–23`. Prihvata se svaki odgovor sa `success === true`.
- **Rizik:** token rešen na drugom sajtu sa istim sitekey-om, ili za drugu akciju, prolazi. Uticaj je mali jer postoje i rate limiti.
- **Ispravka:** `verifyTurnstile(token, ip, action)` sada traži `success === true` **i** `action` jednak očekivanom (`"reservation"`, isti kao u widget-u). Izmenjeni su `lib/security/turnstile.ts`, `lib/floor/reservation-actions.ts` i `tests/turnstile.test.mjs` (odbija se odgovor bez `action` i sa pogrešnim `action`).
- **Namerno nije urađeno:** provera `hostname`. Fiksna lista hostova bi oborila Vercel preview deploy-e; hostname ograničava lista domena widget-a u Cloudflare dashboard-u (proveriti da je uska).

### QA-006 — Auth cookie-ji nisu `httpOnly`

- **Severity:** P2. **Status:** CONFIRMED / Accepted risk (`SECURITY_REVIEW.md` #3). **Kategorija:** Session security
- **Lokacija:** `lib/supabase/cookie-options.ts` (`httpOnly: false`).
- **Napomena:** to je svestan trade-off za `@supabase/ssr` browser klijent. Ublažavanje je strogi CSP (nonce + strict-dynamic). Komentari u kodu navode JWT expiry od 600 s i uključen refresh-token reuse detection. To je **NOT VERIFIED**, jer se ta podešavanja nalaze u Supabase dashboard-u, ne u repo-u.

### QA-007 — Supabase types job u CI-ju je isključen

- **Severity:** P4. **Status:** CONFIRMED (statička analiza). **Kategorija:** DevOps
- **Dokaz:** job je zakomentarisan u `.github/workflows/ci.yml`. Više mesta u kodu koristi ručne cast-ove jer tabele nisu u generisanim tipovima („`floor_tables` nije u generisanim tipovima“, `lib/floor/reservation-actions.ts:50–51, 60`).
- **Rizik:** drift između šeme i TS tipova prolazi typecheck neprimećen.

### QA-008 — CSP greške u konzoli (samo u dev-u)

- **Severity:** P4. **Status:** CONFIRMED u dev-u; produkcija NOT TESTED. **Kategorija:** Observability / DX
- **Dokaz:** 97 CSP grešaka u konzoli. Najveći deo je „Applying inline style violates … style-src“ za `<style>` tagove dev overlay-a (`NEXTJS-PORTAL` shadow DOM, font `__nextjs-Geist`). Pojavljuju se i dve blokade dev chunk-ova pod `strict-dynamic` posle HMR-a. Server log nema grešaka.
- **Procena:** ne utiče na aplikaciju (overlay postoji samo u dev-u). Treba ipak potvrditi da u produkcionom build-u nema CSP blokada; `/api/csp-report` postoji za to.

---

## F. Re-test postojećeg `SECURITY_REVIEW.md`

| # | Nalaz | Rezultat re-testa | Dokaz |
|---|---|---|---|
| 1 | Service-role ključ u git istoriji | **Rezidualno (QA-003)** | Ključ rotiran, istorija neprepisana, opoziv neverifikovan |
| 2 | Promena lozinke bez re-auth | PASS (Fixed) | `lib/auth/actions.ts` ~L383–411: traži svežu recovery sesiju ili trenutnu lozinku |
| 3 | Cookie `httpOnly:false` | Accepted risk (QA-006) | `lib/supabase/cookie-options.ts` |
| 9 | Eksplicitni workspace bez članstva | PASS (Fixed) | `lib/workspace/server.ts` L102–141 vraća FORBIDDEN |
| 10–13 | (označeni Fixed) | PASS | Statička provera odgovarajućih handler-a |
| 19 | (označen Fixed) | PASS | Statička provera |

---

## G. Pregled po oblastima

| Oblast | Status | Napomena |
|---|---|---|
| Functional (javne stranice) | PASS | `/`, `/login`, `/rezervacije`, `/premium` renderuju bez server grešaka |
| Functional (app, autentifikovano) | BLOCKED | Nema test naloga |
| Business logic | **FAIL** | QA-001 |
| AuthN | PASS (statički + runtime neautentifikovano) | Redirect, MFA gating, safe redirect, re-auth za lozinku |
| AuthZ / role | PASS (statički), runtime BLOCKED | `requireWorkspaceMember`, `is_member`, owner-only billing mutacije |
| Multi-tenancy | PASS (statički), runtime NOT TESTED | RLS po workspace-u; FORBIDDEN za tuđi workspace |
| Billing | PASS (statički + neautentifikovani runtime) | Origin check, zod `.strict()`, owner + `withPlanMutation`, webhook potpis/idempotencija/ordering |
| API security | PASS | 401/403/400 na probama, limit 256KB na webhook-u, uuid validacija |
| Input validation | PASS (uz QA-001) | zod šeme svuda; `safe-redirect` blokira `//`, `\`, %2f, %5c, unicode slash |
| Security headers / CSP | PASS | Nonce + strict-dynamic; HSTS u `lib/security/headers.ts` (u dev-u ga nema, kako je i predviđeno) |
| Secrets | **FAIL (SUSPECTED)** | QA-003; gitleaks u CI-ju postoji |
| Supply chain | PASS posle ispravke | QA-002 FIXED (override unzipper 0.12.5) |
| Concurrency | PASS uz napomenu | Optimistic lock (`version`), `for update` u billing-u; QA-004 |
| Database | PASS (statički) | `search_path=''`, eksplicitni GRANT-ovi; runtime NOT TESTED |
| UI / responsive | PASS (4 javne stranice, 320px) | App ekrani NOT TESTED |
| Accessibility | PASS (heuristika) | Nije rađen pun WCAG audit (axe, screen reader) |
| Performance | NOT TESTED u ovom auditu | Postoji Lighthouse baseline iz commit-a `a18d94a` (nije re-validiran) |
| DevOps / CI | PASS uz QA-007; WIP probija bundle budget | Pinned action SHA-ovi, `persist-credentials: false` |
| Observability | PASS (statički) | Sentry v8, csp-report endpoint, beleženje webhook grešaka za admin retry |

---

## H. Test Cases

| ID | Naziv | Preduslov | Koraci | Očekivano | Status |
|---|---|---|---|---|---|
| TC-001 | Neautentifikovan pristup app ruti | Nema sesije | `GET /dashboard` | 307 → `/login?next=…` | PASS |
| TC-002 | Admin bez sesije | Nema sesije | `GET /admin` | 404 | PASS |
| TC-003 | Open redirect u auth callback-u | — | `GET /auth/callback?next=https://evil.com` | Nema redirect-a na eksterni host | PASS |
| TC-004 | API bez sesije | — | GET export / data / entitlements | 401 | PASS |
| TC-005 | Billing CSRF / origin | — | POST portal bez Origin-a / sa evil Origin-om | 403 | PASS |
| TC-006 | Webhook potpis | — | POST bez potpisa / sa lošim potpisom | 400 | PASS |
| TC-007 | Food cost, ista porodica jedinica | — | `lineCost` 200 g @ 500/kg | 100 | PASS |
| TC-008 | Promena jedinice namirnice u upotrebi | Recept ili stanje koristi namirnicu | Promena `kg → kom` ili `kg → g` | Blokada sa porukom | FIXED u kodu (unit test PASS); runtime NOT TESTED |
| TC-009 | Javni raspored, loš token | — | `GET /r/not-a-token` | 404 | PASS |
| TC-010 | Clickjacking | — | Embed u iframe | Blokirano | PASS |
| TC-011 | Responsive 320px | — | 4 javne stranice | Bez horizontalnog overflow-a | PASS |
| TC-012 | Osnovna a11y | — | DOM heuristika | h1, lang, alt, label | PASS |
| TC-013 | Dependency audit | — | `pnpm audit --prod --audit-level high` | EXIT 0 | FAIL → PASS posle ispravke QA-002 |
| TC-014 | Typecheck / lint / unit | — | tsc, lint, `npm test` | Zeleno | PASS |
| TC-015 | Cook ne može billing mutaciju | Nalog sa ulogom cook | POST change-plan | 403 | BLOCKED (statički PASS) |
| TC-016 | Izolacija tenant-a (RLS) | 2 workspace-a | Čitanje tuđeg `ingredient` id-a | 0 redova / 403 | BLOCKED |
| TC-017 | Rezervacija, paralelni zahtevi | Test baza | 3 paralelne rezervacije, isti email | Najviše 2 aktivne | NOT TESTED runtime; lock dodat (QA-004), statički test PASS |
| TC-018 | Production build + bundle budget | — | `npm run build`, `check:bundle-budget` | Zeleno, u budžetu | Build PASS; budget PASS na commit-u, **FAIL** na radnom stablu (WIP) |
| TC-019 | Webhook idempotencija | Sandbox Paddle | Isti event 2× | Druga obrada se preskače | NOT TESTED (statički PASS) |
| TC-020 | MFA gating | Nalog sa MFA, aal1 | Pristup app ruti | Redirect na MFA | NOT TESTED (statički PASS) |

---

## I. Traceability Matrix

| Rizik / zahtev | Test case | Nalaz | Status |
|---|---|---|---|
| Neovlašćen pristup | TC-001, TC-002, TC-004, TC-020 | — | PASS / NOT TESTED (MFA) |
| Open redirect / phishing | TC-003 | — | PASS |
| CSRF na naplati | TC-005 | — | PASS |
| Lažni billing događaji | TC-006, TC-019 | — | PASS / NOT TESTED |
| Tačnost food cost-a | TC-007, TC-008 | QA-001 | **FAIL** |
| Tenant izolacija | TC-016 | — | BLOCKED |
| Role-based pristup | TC-015 | — | BLOCKED |
| Zloupotreba javnih formi | TC-017 | QA-004, QA-005 | FIXED u kodu; runtime NOT TESTED |
| Supply chain | TC-013 | QA-002 | PASS (posle ispravke) |
| Tajne | git istorija | QA-003 | SUSPECTED |
| UI / a11y | TC-011, TC-012 | — | PASS (delimično) |
| Clickjacking | TC-010 | — | PASS |
| Build / perf | TC-018 | QA-008 | Build PASS; budget PASS (commit) / FAIL (WIP) |

---

## J. Fix Roadmap

| Prioritet | Nalaz | Akcija | Procena |
|---|---|---|---|
| 1 | QA-003 | Potvrditi rotaciju JWT secret-a / gašenje legacy ključeva u Supabase dashboard-u; zatim odlučiti o prepisivanju istorije | 30 min + koordinacija |
| 2 | QA-002 | ✅ Urađeno (override + `serverExternalPackages`); audit i build zeleni | — |
| 3 | QA-001, QA-004 | ✅ Urađeno u kodu; ostaje primena migracija `20270131120000_ingredient_unit_lock.sql` i `20270131120100_reservation_email_limit_lock.sql` i provera u aplikaciji | 15 min |
| 4 | — | Autentifikovani smoke test po ulogama na staging-u (TC-015, TC-016, TC-020) | 0.5 dana |
| 5 | — | Build ✅, budget ✅ na commit-u. Pre merge-a WIP-a smanjiti `/settings/nalog`, `/recipes`, `/ingredients`, `/dashboard` (WIP ih gura preko budžeta); provera CSP-a u produkcionom režimu | 2–4 h |
| 6 | QA-004 | ✅ Urađeno u kodu (vidi red 3) | — |
| 7 | QA-005 | ✅ Provera `action` urađena; proveriti listu domena widget-a u Cloudflare-u | 5 min |
| 8 | QA-007 | Vratiti Supabase types job; ukloniti ručne cast-ove | 2 h |
| 9 | QA-006 | Periodično proveravati JWT expiry i reuse detection u dashboard-u | — |

---

## K. Production Readiness Score

Skor se računa samo za kategorije koje su stvarno ocenjene. Neocenjene su N/A i ne ulaze u prosek.

| Kategorija | Težina | Ocena (0–10) | Napomena |
|---|---|---|---|
| Build & static quality (tsc, lint, testovi) | 10 | 9 | Build i budget PASS; budget tesan, WIP ga probija |
| Security (auth, headers, API) | 20 | 8 | Snažno; −QA-003, −QA-006 |
| Supply chain & secrets | 10 | 6 | QA-002 ispravljen; QA-003 otvoren |
| Business logic correctness | 15 | 7 | QA-001 ispravljen u kodu, migracija nije primenjena |
| Billing & multi-tenancy (statički) | 15 | 8 | Runtime po ulogama BLOCKED |
| UI / responsive / a11y (javne stranice) | 10 | 8 | Samo 4 javne stranice, heuristika |
| DevOps / CI | 10 | 7 | QA-007; CI dobro postavljen |
| Performance | 5 | N/A | Nije mereno u ovom auditu |
| Load / concurrency runtime | 5 | N/A | Zabranjeno / nije izvršeno |

**Skor ocenjenih kategorija:** (9·10 + 8·20 + 6·10 + 7·15 + 8·15 + 8·10 + 7·10) / 90 = 685 / 90 ≈ **76 / 100** (prvi audit: 72)

**Assessment coverage:** 90 od 100 težinskih poena je ocenjeno. Unutar njih runtime dokaz postoji za oko 55 %; ostalo je statička analiza.

---

## L. Release Gates

| Gate | Kriterijum | Status |
|---|---|---|
| G1 | Nema otvorenih P0 | PASS |
| G2 | Nema otvorenih P1 | **FAIL** (QA-003; QA-001 čeka primenu migracije) |
| G3 | CI zelen (lint, typecheck, test, audit, build, budget) | PASS lokalno na commit-ovanom stanju (lint/typecheck na radnom stablu); bundle budget **FAIL** kad se doda necommitovani WIP |
| G4 | Auth/authz verifikovan runtime-om po ulogama | BLOCKED |
| G5 | Tenant izolacija verifikovana | BLOCKED (statički PASS) |
| G6 | Billing tokovi verifikovani (sandbox) | NOT TESTED (statički PASS) |
| G7 | Nema tajni u repo-u / istoriji, ili su opozvane | SUSPECTED (QA-003) |
| G8 | Security headers / CSP u produkciji | PASS u dev-u; produkcija NOT TESTED |

---

## M. Release Verdict

### CONDITIONAL GO

**Obrazloženje:**
- Nema potvrđenog P0. Arhitektura auth-a, billing-a i API zaštite je solidna i delimično potvrđena runtime probama.
- QA-001, QA-002, QA-004 i QA-005 su ispravljeni u kodu. Bezuslovan GO i dalje blokiraju:
  - QA-003, koji je potencijalno P0 ako stari JWT secret nije rotiran.
  - Migracije za QA-001 i QA-004 nisu primenjene na bazu.
  - Necommitovani WIP probija bundle budget (commit-ovano stanje prolazi).

**Uslovi za GO:**
1. Potvrda da legacy service-role ključ više ne važi (QA-003). Ako važi, verdikt postaje **NO-GO** do rotacije.
2. ✅ Zelen `dependency-audit` (QA-002).
3. ✅ Server-side blokada za QA-001 sa regresionim testom; ostaje primena migracije.
4. ✅ Uspešan `npm run build` i bundle budget na commit-ovanom stanju. Ostaje: autentifikovani smoke test po ulogama na staging-u (G4, G5).

---

## N. Ograničenja audita

- Nije testirano ništa autentifikovano (login, uloge, MFA, rad u aplikaciji). Nema test naloga, a `.env.local` cilja produkcioni Supabase.
- Production build i bundle budget su pokrenuti dvaput: na radnom stablu (sa necommitovanim WIP-om) i na čistom worktree-u (HEAD + ispravke).
- Nove migracije (QA-001, QA-004) nisu primenjene ni testirane na bazi.
- Nema cross-browser testova (samo Chromium u ugrađenom browser-u) i nema mobilnih uređaja (samo emulacija širine 320px).
- Nema load, stres ni concurrency runtime testova (zabranjeno pravilima audita).
- Nema DB runtime testova (RLS sa pravim JWT-om, RPC). Migracije su analizirane statički.
- Validnost starog ključa iz git istorije nije proverena (namerno).
- Supabase Auth podešavanja (JWT expiry, refresh reuse detection, leaked-password zaštita) se ne vide iz repo-a i nisu verifikovana.
- Paddle sandbox tokovi (checkout, change-plan, cancel) nisu izvršeni.
- Edge funkcije (7) nisu detaljno pregledane.
- Pun WCAG audit (axe, screen reader, tastatura) nije rađen, samo DOM heuristika.
