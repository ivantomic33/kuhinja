# Performance audit — Fudcost (kuhinja)

Datum: 2026-12-07. Mjereno na production deploymentu `kuhinja-o9te93o4w-forum13.vercel.app` (fra1) i Supabase projektu (EU).
Sirovi Lighthouse JSON: `baseline/lh-{mobile,desktop}-{1,2,3}.json` (Lighthouse 12.8.2, headless Chrome).

## 1. Baseline (prije)

### Lighthouse `/` (medijan 3 testa)
| Metrika | Mobilni | Desktop | Cilj |
|---|---|---|---|
| Performance score | 77 | 99 | 90+ |
| LCP | 4,19 s | 0,85 s | ≤ 2,5 s |
| FCP | 1,27 s | 0,39 s | ≤ 1,8 s |
| TBT | 323 ms | 0 ms | ≤ 200 ms |
| CLS | 0 | 0 | ≤ 0,1 |
| Speed Index | 3,74 s | 1,10 s | ≤ 3,4 s |
| TTFB (server) | 49 ms | 47 ms | ≤ 800 ms |
| Ukupno bajtova | 753 KB | 753 KB | — |
| Neiskorišćen JS | 54 KB | 32 KB | — |

LCP element na mobilnom: hero `<img>` (laptop screenshot, 1280×720). Na desktopu: `.landing-ticket-cost` tekst.

### TTFB (curl, medijan, cold cache)
`/` 322 ms · `/login` 228 ms · `/faq` 242 ms. Sve stranice `Cache-Control: private, no-store`, `X-Vercel-Cache: MISS`.

### First-load JS (gzip, `next build`)
recipes 327 KB · ingredients 321 KB · skladiste 319 KB · recipes/[id] 315 KB · dashboard 244 KB · landing 211 KB · root 105 KB.
Najveći chunkovi: supabase-js 56 KB, react-dom 53 KB, Next runtime + serwist 47 KB, framer-motion 43 KB (landing), zod 24 KB (landing), i18n `sr` 17 KB (svaka stranica).

## 2. Urađeno

### P-01 — RLS provjera članstva po redu → jednom po upitu ✅
Migracija: `supabase/migrations/20270127120000_perf_rls_member_subquery.sql` (34 read policyja, primijenjena na projekat).

`is_member(workspace_id, …)` je SECURITY DEFINER funkcija koja se izvršavala za **svaki red**. Nova forma
`workspace_id in (select wm.workspace_id from workspace_members wm where wm.user_id = (select auth.uid()) and is_member(wm.workspace_id, …))`
izvršava se jednom po upitu (hashed subplan).

`EXPLAIN ANALYZE select * from <tabela>` kao owner (aal2), medijan zadnjeg od 3 izvršavanja:

| Tabela | Redova | Prije | Poslije |
|---|---|---|---|
| ingredients | 502 | 96,3 ms | 1,03 ms |
| suppliers | 18 | 25,3 ms | 2,47 ms |
| purchase_orders | 8 | 11,7 ms | 2,47 ms |
| recipe_items | 7 | 1,82 ms | 0,78 ms |
| stock_levels | 3 | 0,97 ms | 0,80 ms |

Trošak prije je linearan (~0,2 ms/red); na 10.000 redova procjena ~2 s → ~5 ms (**procjena**).

**Ekvivalencija**: broj vidljivih redova za 29 tabela × 7 scenarija (cook, chef, manager, owner, owner bez MFA/aal1, ne-član, bez `sub`) — prije i poslije u istoj (rollback) transakciji, pa ponovo nakon primjene: 203/203 identično. Uloge niže od ownera simulirane privremenom promjenom uloge u transakciji koja se uvijek poništava.

**Namjerno nije dirano**: `workspace_members_*` (rekurzija kroz RLS), `alerts_require_paid_access` (feature zavisi od kolone `kind`), `workspaces_select_member` (po `id`), write policyji (upisi po jedan red).

**Rollback**: za svaki policy iz migracije, originalni izraz je unutrašnji uslov bez podupita, s `wm.workspace_id` → `workspace_id`, npr.
`alter policy pos_imports_select_member on public.pos_imports using (public.is_member(workspace_id, 'cook') and public.workspace_has_feature(workspace_id, 'pos_import'))`.
Za `purchase_orders_require_paid_access` i `suppliers_require_paid_access` isto i za `with check`.

### P-05 — zod van landing bundlea ✅
`components/marketing/landing-links.ts` je uvozio `checkoutHref` iz `lib/billing/checkout-intent.ts`, koji na vrhu uvozi `zod`. `checkoutHref` je premješten u `lib/billing/checkout-href.ts` (bez zod-a), a `checkout-intent.ts` ga re-exportuje, pa ostalih 10 importera ostaje nepromijenjeno. Generisani URL je identičan.

| Metrika | Prije | Poslije |
|---|---|---|
| First-load JS `/` (gzip) | 211 KB | 185,7 KB |
| zod chunk na `/` | da (`1946`, 24 KB gz) | ne |

Rollback: vratiti `checkoutHref` u `checkout-intent.ts` i import u `landing-links.ts`.

### P-04 — `ProtectedAppShell` waterfall ✅ (dobitak = **procjena**)
Prije je `loadShellContext` (workspace → profil → venues/plan/trebovanje) krenuo tek **nakon** `await hasRequiredConsents` i `await Promise.all([plan, gate])`, iako mu treba samo `user`. Kritični put po app stranici:

```
prije:   requireUser → consents ─┐                     → shell: [workspace‖profil] → [venues‖plan‖count]
                     plan → gate ┴→ (čeka oba) ────────┘
poslije: requireUser → consents ‖ plan → gate ‖ shell: [workspace‖profil] → [venues‖plan‖count]
```

`loadShellContext` sada prima `plan`/`isAdmin` kao promise i čeka ih tek na kraju; čitanja kreću odmah. Redirekti (`/auth/legal-consent`, `/odrzavanje`) i njihov redoslijed su isti; napušteni `shellPromise` je označen kao obrađen. Čitanja su ista i RLS-ograničena — jedina razlika: korisnik bez saglasnosti sada pokrene i shell čitanja koja se odbace (bez upisa).

Očekivano: −1 do 2 Supabase round-tripa na kritičnom putu svake app stranice, **procjena ~20–60 ms** (fra1 ↔ EU). Nije izmjereno: login testnim nalogom bi išao na produkcijski Supabase. Provjera: Vercel Observability → trajanje funkcije za `/dashboard` 24 h prije/poslije deploya (p50/p95), ili k6 `app` scenarij iz Faze E.

Rollback: u `ProtectedAppShell.tsx` vratiti `await loadShellContext(...)` iza `Promise.all([planDetailsPromise, gatePromise])` s `plan: planDetails.plan, isAdmin: gate.isAdmin` (i `void resolveActiveWorkspace()` warm-up); `shell-data.ts` može ostati (prihvata i obične vrijednosti).

### P-03 — Middleware bez `getUser()` za korisnike bez MFA ✅ (dobitak = **procjena**)
Na svakom punom učitavanju zaštićene HTML stranice middleware je zvao `supabase.auth.getUser()`, tj. mrežni poziv Auth serveru, samo da bi pročitao listu MFA faktora (`mfaPending`). Klijentske navigacije (RSC/Flight) su već koristile `getClaims()`.

Izmjene:
- Migracija `supabase/migrations/20270127130000_perf_mfa_enrolled_claim.sql` (primijenjena): postojeći `auth_hook_custom_access_token` dodaje potpisani claim `mfa_enrolled` (postoji li verifikovan faktor) pri izdavanju tokena. Ako proračun padne, claim izostaje (fail-open na originalne claimove, kao i prije).
- `lib/supabase/middleware.ts`: prvo `getClaims()` (lokalna provjera asimetričnog potpisa). Ako je `aal2` ili `mfa_enrolled === false`, nema mrežnog poziva. Inače (`mfa_enrolled: true` ili token bez claima) slijedi isti `getUser()` put kao prije.

Provjera: hook testiran u rollback transakciji za svih 8 korisnika (1 s MFA → `true`, 6 → `false`, suspendovani → isti 403); grantovi nepromijenjeni. Novi test u `tests/api-http.test.mjs` pokriva sva 4 slučaja; 149/149.

Očekivano: 1 Auth round-trip manje po punom učitavanju app stranice za korisnike bez MFA (7 od 8), **procjena ~30–100 ms TTFB**. Tokeni izdati prije migracije nemaju claim, pa dobitak počinje nakon prvog refresha (≤ 1 h). Provjera: Vercel Observability → trajanje middlewarea / TTFB `/dashboard` prije/poslije; Supabase Auth logovi → broj `GET /user` treba pasti.

Sigurnosni trade-off (svjesno prihvaćen):
- Opozvana sesija (npr. odjava sa svih uređaja) više se ne odbija u middlewareu do isteka JWT-a (≤ 1 h). Isto već važi za PostgREST/RLS i za `requireUser`; server akcije i dalje zovu `getUser()`.
- Ako korisnik uključi MFA na jednom uređaju, token na drugom uređaju nosi `mfa_enrolled: false` do refresha (≤ 1 h), pa middleware ne preusmjerava na 2FA. Podaci ostaju zaštićeni jer RLS (`mfa_satisfied()`) čita žive faktore iz baze.

Rollback: ukloniti blok `getClaims()` na početku "user" grane u `lib/supabase/middleware.ts` (i test); hook može ostati (dodatni claim se ignoriše), ili vratiti definiciju iz `20261227120300_admin_panel_rpcs.sql`.

### P-02 — mjerenje prije odluke
`curl` 5×, `time_starttransfer − time_appconnect` (bez DNS/TCP/TLS), production, medijan:
`/` 197 ms · `/faq` 127 ms · `/pravila-koriscenja` 119 ms (sve `X-Vercel-Cache: MISS`) · `/robots.txt` 84 ms (`HIT`, statičan, prolazi isti middleware).
Ranija procjena "230–320 ms → < 50 ms" je uključivala mrežu; realan dobitak statičnog keša je ~40–110 ms po učitavanju javne stranice (**procjena** na osnovu `/robots.txt`).

Zašto nije trivijalno: Next.js 15 `experimental.sri` hashira samo JS fajlove; inline `self.__next_f.push(...)` skripte (RSC payload) i dalje traže nonce, `'unsafe-inline'` ili per-stranica hash izračunat **nakon** builda. Statična stranica bez važećeg CSP-a gubi sav JS (vidi komentar u `app/layout.tsx`).

### P-LCP: dijagnoza, bez izmjene koda (dvije hipoteze odbačene mjerenjem)
LCP element je `/landing/pileca-supa.webp` (hero, `LandingHero.tsx`). Lighthouse 12.8.2, mobilni preset, 3 testa po varijanti. Sirovi JSON je u `lcp-probe/` (production) i `lcp-local/` (`next start`).

| Varijanta | LCP (sim.) | FCP (sim.) | Observed FCP / LCP | Prioritet slike |
|---|---|---|---|---|
| Production baseline | 4190 ms | – | – | Low |
| Production, `--force-prefers-reduced-motion` | 3690 / 4140 / 4165 | ~1270 | 896–1791 / **isto** | Low |
| Lokalno, prije | 3873 / 4019 / 4024 | 2261–2710 | 1077 / 2192 | Low |
| Lokalno, `fetchPriority="high"` | 4098 / 4148 / 4094 | 2261 | 1068 / 2203 | High |

1. **Hipoteza "hero animacija kasni LCP": odbačena.** Sa reduced-motion (bez animacija) LCP ostaje 3,7–4,2 s.
2. **Hipoteza "slika se preuzima kasno": odbačena.** Slika je već preload-ovana kroz `Link` header (React iz `priority`). Next 15.5 `priority` ne postavlja `fetchpriority`, pa je slika išla kao Low. Uz `fetchPriority="high"` je High u headeru i na `<img>`, ali LCP se nije pomjerio (medijan 4019 → 4098 ms, unutar šuma). Izmjena je vraćena, jer nema izmjerenog dobitka.
3. **Stvarni uzrok je render delay, ne mreža.**
   - Lokalno slika stigne za ~3 ms, a `load` se okine na ~210 ms. Prvi paint je ipak tek na ~1,1–1,7 s, a uz reduced motion LCP = FCP.
   - U traceu je main thread između ~600 ms i FCP uglavnom slobodan, dok GPU proces (`CrGpuMain`) ima taskove od 97–205 ms. Prvi frame čeka rasterizaciju.
   - `Style & Layout` iznosi 529 ms na neprigušenom CPU-u (DOM 1391 element, globalni CSS 193 KB raw / 34 KB gz).
   - Pošto se prvi paint desi tek nakon što je sav JS preuzet i izvršen, Lantern simulacija LCP-u pripisuje i preuzimanje ~190 KB JS-a na 4G (sim. LCP 4,1 s naspram sim. FCP 2,3 s).
4. **PRETPOSTAVKA: rasterizaciju skupo čine hero efekti.** To su `filter: blur(48px)` (`.fx-lamp-glow`), `blur(1.5cqw)` (`.fx-laptop-shadow`), `preserve-3d` laptop i više `mask-image` gradijenata. Headless Chrome rasterizuje softverski (SwiftShader), pa lab broj vjerovatno pretjeruje u odnosu na uređaj sa GPU-om. Provjera: (a) RUM LCP sa stvarnih telefona (P-10); (b) dijagnostički build sa privremeno ugašenim `filter` na ta dva elementa, mjeriti pa vratiti. Efekte ne skidati bez odluke, jer to mijenja izgled.

### P-10: RUM (Speed Insights) i CI budžet za JS ✅
**RUM.** Sentry je u kodu, ali na Vercelu nema `SENTRY` varijabli, pa je u produkciji ugašen i podataka sa stvarnih uređaja nije bilo.
- Nova zavisnost `@vercel/speed-insights@2.1.1`, izbor korisnika. Odbačene alternative su uključivanje Sentryja (treba nalog i DSN) i vlastiti `/api/vitals` + Supabase (više koda i javni endpoint za upis).
- Cijena: komponenta u root layout chunku (cijeli chunk 3,1 KiB gz) plus odložena (`defer`) skripta sa istog origina `/_vercel/speed-insights/script.js`.
- CSP se ne mijenja: skriptu ubacuje JS koji već ima nonce (`strict-dynamic`), a podaci idu na `'self'`.
- `components/layout/SpeedInsights.tsx` šalje samo šablon rute. `/invite/[token]` i `/r/[token]` nose tajne u putanji, a query string se ne šalje nikad; događaji bez rute se odbacuju. Test je u `tests/speed-insights.test.mjs`.
- Potrebno je **uključiti Speed Insights u Vercel dashboardu** (Project → Speed Insights). Dok to nije urađeno, skripta odgovara 404 i ništa se ne šalje. Lokalno (`next start`) je 404 normalan.
- Šta pratiti: LCP p75 za `/` na mobilnom. To je odgovor na pretpostavku iz P-LCP (koliko je lab LCP od 4,1 s realan).

**CI budžet.** `scripts/check-bundle-budget.mjs` (`pnpm check:bundle-budget`, korak poslije `pnpm build` u `ci.yml`) sabira gzip first-load JS po ruti iz `.next/` manifesta: root main fajlovi, svi layouti iznad stranice i sama stranica. Build pada ako ruta pređe budžet. Bez nove zavisnosti.

**Ispravka baselinea.** Ranije brojke first-load JS-a (sekcija 1, P-05) nisu uključivale chunkove layouta, jer ih unosi stranica u `app-build-manifest.json` ne sadrže. Razlike (npr. −24 KB zod) i dalje važe, ali apsolutne vrijednosti su veće. Stvarno stanje sa Speed Insights: `/` 188,8 KiB · recipes 375,2 · ingredients 369,3 · dashboard 367,9 KiB.

Rollback: ukloniti `<SpeedInsights />` iz `app/layout.tsx`, komponentu, test i zavisnost; ukloniti CI korak i skriptu.

### P-06 — supabase-js van first-load JS-a ✅ (−70 KiB gz izmjereno; TBT/INP dobitak = **procjena**)
**Dokaz.** `/(app)/layout` je statički uvlačio supabase-js (chunkovi `7331` 55,5 KiB + `5c98bdb9` 14,0 KiB gz) u **svaku** app stranicu. Lanac: `AppShell` → `useSupportUnread` → `useSupportTicketUpdates` (realtime za tikete) i `clear-client-state` → `resetBrowserClient`.

**Uzrok.** Klijent se koristi tek u efektu ili handleru, ali je statički import stavlja u chunk koji mora biti preuzet i parsiran prije hydrationa.

**Rješenje (obrazac koji projekat već koristi u `usePlan`, `offline/cache`, `*-sync`).** `await import("@/lib/supabase/client")` na mjestu upotrebe:
1. Shell: `useSupportTicketUpdates` (import u efektu; ako chunk ne stigne, ostaje postojeći 30 s polling), `clear-client-state`.
2. Stranice: `Delete{Recipe,Ingredient,Template}Button`, `CreateTemplateSheet`, `DeleteAccountButton`, `saveRecipeItems`, `useEntitlements`, `lib/stock/{read,actions}`, `StockWorkspace` (realtime u efektu; 15 s polling ostaje kao fallback).

Ponašanje je isto: supabase-js se i dalje preuzima na svakoj app stranici (realtime pretplata u shellu), ali poslije hydrationa, ne prije. Offline: `/_next/static` ide kroz CacheFirst u SW-u, pa je chunk keširan nakon prve online posjete, kao i prije.

| Ruta (first-load JS gz, sa layoutima) | Prije | Poslije |
|---|---|---|
| recipes | 375,2 | 305,0 |
| ingredients | 369,3 | 299,1 |
| dashboard | 367,9 | 297,7 |
| skladiste | 367,2 | 297,0 |
| ostalih 25 app ruta + `auth/legal-consent` | | −70,1 do −70,8 |

Ostaje statički (namjerno): `settings/nalog` (349,9, `SecurityFactors`), admin panel, `login/2fa` i `admin/2fa`. To su MFA i admin tokovi koji klijent trebaju odmah; mali saobraćaj, a dirati ih ne vrijedi rizika.

Provjera: build, `pnpm check:bundle-budget`, 150/150 testova, typecheck, lint. U pregledniku (`next start`, prijavljen korisnik) chunk nije u HTML-u, realtime `phx_join` za `workspace:<venue>` ide preko već otvorenog socketa, `fetchStockRows` (`venues`, `ingredients`) prolazi, recipes i ingredients se renderuju bez grešaka. Brisanje i snimanje nisam kliktao (mijenjaju podatke).

Usput: build je pao sa `TypeError … reading 'length'` u webpack `WasmHash` i bez ove izmjene. Uzrok je bio oštećen `.next/cache/webpack` (1,5 GB); nakon brisanja keša build prolazi.

Rollback: vratiti statičke importe u 11 navedenih fajlova (`git checkout` tih fajlova) i budžet na 380.

### P-07 — `sr` rječnik po sekcijama ✅ (−4 do −16 KiB gz izmjereno na 47 ruta)
**Dokaz.** Cijeli `lib/i18n/sr.ts` (55 KB, chunk `8660` 16,6 KiB gz) bio je u first-load JS-u ~58 ruta, uključujući landing, auth i legal. Landing je nosio tekstove dashboarda, onboardinga, skladišta itd.

**Uzrok.** `sr` je bio jedan objekat (`export const sr = { … }`), a webpack ne može izbaciti nekorišćena svojstva objekta.

**Rješenje.**
1. Svaka sekcija je postala zaseban modul `lib/i18n/sr/<sekcija>.ts` (sadržaj nepromijenjen, generisano skriptom). `sr.ts` je sada barrel s re-exportima.
2. 149 importa: `import { sr }` → `import * as sr`. Svi `sr.x.y` pozivi ostaju isti.
3. `next.config.ts`: pravilo `sideEffects: false` samo za `lib/i18n/sr*` (isti mehanizam koji Next koristi za svoje barrel module). Bez njega je webpack sve sekcije spojio u jedan modul i dobitak je bio 0,0 KiB (izmjereno).

Neiskorišćeni tipovi `SrDictionary` i `SrKey` su obrisani (nigdje se nisu koristili).

| Ruta (first-load JS gz, sa layoutima) | Prije | Poslije |
|---|---|---|
| `/` (landing) | 188,8 | 176,4 |
| legal stranice, `rezervacije`, `faq`, `invite` | | −16,0 do −16,1 |
| auth (login, register, reset, forgot, 2fa, legal-consent) | | −14,2 do −14,6 |
| app rute | | −4,4 (shift/[id]) do −15,4 (tutorijal, settings) |
| recipes / ingredients / dashboard | 305,0 / 299,1 / 297,7 | 297,4 / 293,4 / 288,2 |
| `settings/nalog` | 349,9 | 337,6 |
| admin panel, `checkout`, `welcome`, `r/[token]` | | 0,0 do −0,5 |

Nijedna ruta nije porasla. Budžeti su spušteni na 300 (app), 180 (`/`) i 340 (`settings/nalog`).

Provjera: build, budget, 150/150 testova, typecheck, lint. `grep` nije našao pristup `sr` cijelom objektu (`sr[key]`, spread, `Object.keys`), pa je statička analiza webpacka sigurna. U pregledniku (`next start`, prijavljen korisnik) 12 ruta (app, settings, premium, legal, marketing, tutorijal) renderuje bez `TypeError`. Landing chunkovi sadrže marketing tekstove, a ne sadrže dashboard, pwa ni exports.

Usput (nije od P-07): `/shift` → server `redirect()` na `/shift/<id>` u konzoli baca React error #310 iz Next routera. Ponavlja se i kad se ukloni `sideEffects` pravilo (sve sekcije u bundle-u, kao prije), dakle postoji od ranije.

Rollback: obrisati pravilo iz `next.config.ts` (vraća stanje "sve sekcije u jednom modulu", funkcionalno isto) i budžete vratiti na 310/192/352. Za puni povrat: `git checkout lib/i18n/sr.ts`, obrisati `lib/i18n/sr/` i vratiti importe na `import { sr }`.

### P-08 — framer-motion funkcije van first-load JS-a na javnim stranicama ✅ (−27 KiB gz izmjereno; app rute +1,5)
**Dokaz.** framer-motion je bio u jednom chunku (`2773`, 43,3 KiB gz) na 40 od 67 ruta, uključujući `(marketing)` i `(legal)` layout. Landing ga je učitavao samo zbog footera (`ruixen-footer03`: jedan `whileInView` ulaz) i `LandingFaq` harmonike. `/faq` dodatno zbog `faq-tabs`.

**Uzrok.** `motion.*` komponenta statički uvozi sve funkcije (animacije, gestove, drag, layout) i cijeli animacioni engine.

**Rješenje** (ugrađeno u framer-motion, bez nove zavisnosti):
1. `components/ui/LazyDomMotion.tsx`: `<LazyMotion>` koji `domAnimation` (animate, exit, hover/tap/focus, inView) učitava dinamičkim importom (`components/ui/motion-features.ts`), u async chunku poslije hidratacije.
2. `ruixen-footer03`, `LandingFaq` i `faq-tabs`: `motion.*` → `m.*`, omotano u `LazyDomMotion`. Animacioni propovi su nepromijenjeni. Nijedna od ove tri komponente ne koristi layout ni drag, pa `domMax` nije potreban.

App rute (sidebar `layoutId`, `useAnimate`, `animate()`, `BottomSheet`) nisu dirane. Njihova konverzija je veći refaktor s većim rizikom.

| Ruta (first-load JS gz, sa layoutima) | Prije | Poslije |
|---|---|---|
| `/` (landing) | 176,4 | 149,1 |
| legal stranice, blog, `kako-poceti` | | −27,5 |
| `/faq` | 164,2 | 137,1 |
| app rute, `login/2fa` | | +1,5 do +1,6 |
| `premium`, `rezervacije` | | +1,8 |
| admin, `welcome`, `odrzavanje`, `_not-found` | | +0,1 |

**Trade-off.** framer-motion je sada podijeljen na dio koji dijele javne i app rute (15,6 KiB gz) i dva chunka samo za app rute. Isti kod u tri chunka umjesto u jednom znači više webpack omotača i nešto lošiji gzip. Zato app rute nose +1,5 KiB (izmjereno). Prihvaćeno: javne stranice su prva posjeta, SEO i LCP, a hashirani app chunkovi su poslije prve posjete u HTTP kešu. Budžet app ruta i dalje prolazi, ali je rezerva mala: recipes 298,9/300, `settings/nalog` 339,1/340.

**Ponašanje.** SSR markup je isti, jer `m.*` računa početne stilove bez funkcija. Animacija se pokreće kad se async chunk učita, nekoliko ms poslije hidratacije. Klik prije toga bi promijenio stanje bez animacije (**PRETPOSTAVKA**: u praksi neprimjetno, nije izmjereno na sporoj mreži).

Provjera: build, budget, 150/150 testova, typecheck, lint. U pregledniku (`next start`) na `/faq` features chunk `5993.*.js` se učitava async. Pitanje se otvara do `height: auto; margin-bottom: 16px`, plus se rotira na 45°, tab kategorije animira, a footer kolone završe na `transform: none`. Landing `/` (bez kolačića, curl) SSR-uje FAQ i footer. `LandingFaq` interakcija nije klikana u pregledniku (prijavljen korisnik se preusmjerava na `/dashboard`), ali koristi isti obrazac kao provjereni `faq-tabs`.

Usput: `export { domAnimation as default } from "framer-motion"` (re-export) je srušio `next build` s `TypeError … reading 'length'` bez stack trace-a (**PRETPOSTAVKA**: `optimizePackageImports` barrel transform). Zato `motion-features.ts` koristi običan import i `export default`.

Rollback: u tri komponente vratiti `m` → `motion` i ukloniti `LazyDomMotion` omotač, obrisati `LazyDomMotion.tsx` i `motion-features.ts`, a budžet `/` vratiti na 180.

## 3. Prioritizacija (Faza D)

| ID | Problem | Sloj | Uticaj | Težina | Rizik | Očekivani dobitak (procjena) | Red |
|---|---|---|---|---|---|---|---|
| P-01 | RLS `is_member` po redu | DB | 5 | 2 | nizak | liste 100 ms → 1 ms, skalira s brojem redova | ✅ |
| P-05 | `zod` na landingu preko `checkoutHref` | FE bundle | 3 | 1 | nizak | −24 KB gz JS na `/` | ✅ |
| P-04 | Waterfall u `ProtectedAppShell` (consent → plan → shell) | Backend | 4 | 2 | nizak | −1 do 2 Supabase round-tripa po app stranici (~20–60 ms) | ✅ |
| P-03 | Middleware `getUser()` (mrežni poziv) na svakom punom učitavanju app stranice | Edge/Auth | 4 | 3 | srednji (sigurnost) | −1 Auth round-trip (~30–100 ms TTFB) za korisnike bez MFA | ✅ |
| P-02 | Sve stranice dinamične (nonce CSP) → nema CDN keša | Infra | 3 | 4 | srednji–visok (CSP, statične stranice bez JS-a) | izmjereno: server-dio TTFB javnih stranica 119–197 ms (MISS) vs. statični odgovor kroz isti middleware 84 ms (`/robots.txt`, HIT) → **~40–110 ms** | ne isplati se sada (odluka: dobitak ~40–110 ms ne opravdava rizik statičnih stranica bez JS-a) |
| P-LCP | Mobilni LCP 4,19 s = hero slika | FE | 4 | 3 | srednji (izgled) | uzrok je render delay (raster/stil), ne preuzimanje slike; animacija i `fetchpriority` izmjereno bez efekta | dijagnoza ✅, fix čeka RUM ili A/B efekata |
| P-06 | supabase-js (70 KiB) u first-load JS-u svake app stranice | FE bundle | 3 | 3 | srednji | −70 KiB gz na 30 ruta (izmjereno) | ✅ |
| P-07 | Cijeli `sr` rječnik (17 KB gz) na svakoj stranici | FE bundle | 2 | 3 | nizak | −4 do −16 KiB gz na 47 ruta, landing −12,4 (izmjereno) | ✅ |
| P-08 | framer-motion (43 KB) na javnim stranicama | FE bundle | 2 | 2 | nizak | −27 KiB gz na `/`, legal, faq; app rute +1,5 (izmjereno) | ✅ |
| P-10 | Nema RUM ni CI budžeta | Observability | 3 | 2 | nizak | regresije uhvaćene prije produkcije; realan LCP p75 | ✅ (Speed Insights treba uključiti u dashboardu) |
| P-09 | Realtime WAL polling | DB | 2 | 3 | — | — | ne isplati se sada (odluka korisnika) |
| — | 24 neindeksirana FK, 47 neiskorištenih indeksa | DB | 1 | 1 | nizak | zanemarivo na <1.000 redova | ne isplati se sada |

## 4. Mjerenje (Faza E)

### Ponavljanje nakon svake izmjene
- Lighthouse: ista komanda kao baseline (3× mobilni, 3× desktop, medijan) → `docs/perf/after-<ID>/`.
- DB: `EXPLAIN (ANALYZE)` kao authenticated + aal2 claims, isti upiti.
- Bundle: `ANALYZE=true npm run build`, first-load JS po ruti.

### k6 (backend) — `k6 run -e BASE=https://… -e COOKIE='sb-…' load.js`
```js
import http from "k6/http";
import { check } from "k6";

export const options = {
  scenarios: {
    public: { executor: "constant-arrival-rate", rate: 20, timeUnit: "1s", duration: "2m", preAllocatedVUs: 20, exec: "publicPages" },
    app: { executor: "constant-arrival-rate", rate: 5, timeUnit: "1s", duration: "2m", preAllocatedVUs: 10, exec: "appPages" },
  },
  thresholds: {
    "http_req_duration{scenario:public}": ["p(95)<400"],
    "http_req_duration{scenario:app}": ["p(95)<1200"],
    http_req_failed: ["rate<0.01"],
  },
};

const BASE = __ENV.BASE;
// Use a dedicated test account's session cookie; never a real user's.
const headers = { cookie: __ENV.COOKIE || "" };

export function publicPages() {
  for (const p of ["/", "/faq", "/login"]) check(http.get(BASE + p), { "200": (r) => r.status === 200 });
}

export function appPages() {
  for (const p of ["/dashboard", "/ingredients", "/recipes"]) check(http.get(BASE + p, { headers, redirects: 0 }), { "200": (r) => r.status === 200 });
}
```

### Budžeti (CI)
| Budžet | Vrijednost |
|---|---|
| First-load JS `/` (sa layoutima) | ≤ 155 KiB gz, sada 149,1 (CI: `pnpm check:bundle-budget`) |
| First-load JS app rute (sa layoutima) | ≤ 300 KiB gz, sada najviše 298,9 (recipes); izuzetak `settings/nalog` ≤ 340 (339,1) |
| LCP mobilni `/` | ≤ 2,5 s |
| TBT mobilni `/` | ≤ 200 ms |
| CLS | ≤ 0,1 |
| App stranica P95 (k6) | ≤ 1200 ms |

Provjera: Lighthouse CI (`@lhci/cli`, ~devDependency, pokreće se samo u CI) na preview URL-u s `assertions` iz tabele, i skripta koja čita `.next/` build manifest i pada ako ruta pređe budžet. Alternativa bez nove zavisnosti: `npx lighthouse` + `node` provjera JSON-a kao gore.

### RUM i alerti
- Vercel Speed Insights (P-10): LCP/INP/CLS/FCP/TTFB p75 po ruti sa stvarnih uređaja, uz uslov da je uključen u dashboardu.
- Alerti: LCP p75 > 2,5 s, INP p75 > 200 ms, P95 app stranica > 1,5 s, stopa 5xx > 1 % (Sentry / Vercel Observability).
- DB: `pg_stat_statements` top 10 po `total_exec_time` sedmično.

## 5. Završni checklist
- [x] Funkcionalnost nepromijenjena — 150/150 testova + typecheck + lint nakon P-10; RLS ekvivalencija 203/203 (P-01)
- [x] Sigurnost i privatnost keša provjereni — P-01 ne mijenja ko vidi šta; Supabase security advisori bez novih upozorenja; P-03 trade-off (opoziv sesije ≤ 1 h u middlewareu) opisan gore, RLS nepromijenjen
- [x] SEO i pristupačnost netaknuti — P-01 je samo DB
- [x] Metrike prije/poslije dokumentovane — ovaj dokument; RUM (Speed Insights) nakon uključivanja u dashboardu
- [x] Performance budžeti u CI — first-load JS po ruti (`pnpm check:bundle-budget`, P-10); Lighthouse CI nije uveden (lab LCP nepouzdan u headless, vidi P-LCP)
- [x] Rollback plan — u migraciji i ovdje
