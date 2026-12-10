# Foodrino — bezbednosni pregled i plan ojačavanja (7. 12. 2026)

**Stack (izveden iz koda, nije pretpostavka):** Next.js 15.5 App Router na Vercelu (Fluid/Node runtime) ·
Supabase (Postgres + RLS, Auth sa PKCE kolačićima, TOTP MFA, Edge Functions) · Paddle (plaćanja, webhook) ·
Resend (mejl) · Sentry · Serwist PWA · pnpm.
**Autentifikacija:** Supabase sesije u `sb-*-auth-token` kolačićima (kratkotrajni JWT + refresh token), a ne
ručno pravljeni JWT.
**Funkcije:** upload Excel/CSV fajlova, plaćanja, javni API za rezervacije, admin panel sa step-up MFA,
izvozi u PDF/XLSX, Google OAuth za recenzije, marketinški mejlovi.

**Kako je pregled rađen:** pročitani su `middleware.ts`, `next.config.ts`, `lib/security/*`, `lib/server/api.ts`,
svih 21 `app/api/**/route.ts`, putanje za upload i javne server akcije. Pokrenut je Supabase security advisor
nad produkcionom bazom, a SQL-om je provereno svih 118 `SECURITY DEFINER` funkcija.
**Šta nije pokriveno:** podešavanja u Supabase i Vercel dashboard-u (osim onoga što prijavljuje advisor),
Paddle nalog, DNS i ručni penetracioni test. Brojevi za latenciju su procene, nisu merenja.

> **Ukratko:** aplikacija je već iznad proseka za ASVS L2. Velika ojačavanja ne trebaju. Ostalo je
> **9 konkretnih rupa** (odeljak 0). Nijedna nije kritična. Najvažnija je javna forma za rezervaciju (P1).

---

## 0. Tabela prioriteta — samo ono što STVARNO fali

| # | Zaštita | Težina | Uticaj na performanse | Prioritet |
|---|---|---|---|---|
| G1 | Turnstile i `failClosed` na javnoj formi za rezervaciju stola (`lib/floor/reservation-actions.ts`) | niska | ~0 ms za korisnika; jedan `siteverify` poziv (~50–150 ms) samo pri slanju forme | **P1** |
| G2 | Supabase Auth → „Prevent use of leaked passwords" (HaveIBeenPwned) | 1 klik (Pro plan) | ~0 (proverava se samo pri promeni lozinke) | **P1** |
| G3 | Supabase Auth → „Time-box user sessions" = 7 d (pravo ograničenje, ne samo u aplikaciji) | 1 klik (Pro plan) | 0 | **P1** |
| G4 | `Cross-Origin-Opener-Policy: same-origin-allow-popups` | 1 linija | 0 | **P1** |
| G5 | Fiksan `search_path` na 8 SQL funkcija (advisor WARN) | migracija od 8 linija | 0 | P2 |
| G6 | Dependabot za npm i GitHub Actions | 1 fajl | 0 (samo CI) | P2 |
| G7 | `Cross-Origin-Resource-Policy: same-origin` samo na `/api/*` | 1 linija | 0 | P2 |
| G8 | CAPTCHA za registraciju i reset lozinke (Supabase ugrađeni Turnstile) | niska–srednja | ~0 | P2 |
| G9 | Alarmi na Sentry/Vercel logove (talasi 401/429/5xx, neuspele prijave) | niska | 0 | P2 |
| — | `pg_trgm` u šemi `public` (advisor WARN) | srednja (premeštanje ekstenzije dira indekse) | 0 | P3 / ne raditi |

### Već urađeno (ne dirati, samo održavati)

| Oblast | Gde | Stanje |
|---|---|---|
| CSP sa nonce-om po zahtevu, `strict-dynamic`, bez `unsafe-inline` za skripte, `frame-ancestors 'none'`, report-uri | `lib/security/csp.ts`, `middleware.ts` | ✅ |
| HSTS 2 god + preload, nosniff, XFO DENY, Referrer-Policy, Permissions-Policy | `lib/security/headers.ts` | ✅ |
| `Cache-Control: private, no-store` na `/api`, admin i privatnim stranicama | `middleware.ts`, `next.config.ts` | ✅ |
| Rate limit sa HMAC ključem (bez sirovih IP adresa i mejlova u bazi), `failClosed` za auth | `lib/security/rate-limit.ts` | ✅ |
| IP klijenta samo iz zaglavlja koje postavlja pouzdani proxy (`x-real-ip` na Vercelu) | `lib/security/client-ip.ts` | ✅ |
| CSRF: provera Origin-a na svim mutirajućim API rutama i allowlist za Server Actions | `lib/security/origin.ts` | ✅ |
| Svaka API ruta: `requireApiUser` (auth + 120 zahteva/min po korisniku) i Zod | `lib/server/api.ts` | ✅ |
| Ograničen body (stream i Content-Length), upload ≤ 5 MB, magic bytes, zaštita od zip-bombe | `lib/security/body-size.ts`, `lib/pos-import/zip-guard.ts` | ✅ |
| Paddle webhook: potpis, ograničen body, idempotentnost | `app/api/webhooks/paddle` | ✅ |
| MFA (TOTP, aal2), step-up za admin, admin rute vraćaju 404 umesto 403 | `middleware.ts`, `components/admin/MfaSetup.tsx` | ✅ |
| Lozinka ≥ 12 karaktera, rate limit po IP-u i mejlu za login/register/forgot | `lib/schemas/auth.ts`, `AUTH_RATE_LIMITS` | ✅ |
| Sesija traje najviše 7 dana (iz `amr` claim-a), „zapamti me" = session cookie | `lib/auth/session-policy.ts` | ✅ (samo na nivou aplikacije, vidi G3) |
| Bezbedan redirect posle logina | `lib/auth/safe-redirect.ts` | ✅ |
| RLS na svim tabelama; svih 118 `SECURITY DEFINER` funkcija proverava pozivaoca | Supabase | ✅ proveren SQL-om |
| Google refresh token šifrovan (`GOOGLE_TOKEN_KEY`), potpisani unsubscribe linkovi, unsubscribe preko GET ne radi ništa | `.env.example`, `app/api/email/unsubscribe` | ✅ |
| Sentry scrub, CSP izveštaji idu kroz sopstveni endpoint koji čisti tokene | `lib/security/sentry-scrub.ts`, `app/api/csp-report` | ✅ |
| CI: frozen lockfile, `pnpm audit --prod` blokira, gitleaks, CodeQL security-extended, akcije zakucane na SHA | `.github/workflows/ci.yml` | ✅ |
| Secretlint i pre-commit hook za tajne | `package.json`, `scripts/` | ✅ |
| Service worker ne kešira HTML stranice sa prijavom | `next.config.ts` (`cacheOnNavigation: false`) | ✅ |

---

## 1. Threat modeling (STRIDE za ovaj stack)

| STRIDE | Pretnja u Foodrino-u | Postojeća kontrola | Rupa |
|---|---|---|---|
| **S**poofing | Credential stuffing, preuzimanje naloga | rate limit po IP-u i mejlu, MFA, min. 12 karaktera | G2 (procurele lozinke), G8 |
| **T**ampering | Lažni Paddle webhook, mass assignment preko RPC-a | potpis i Zod, RPC sa eksplicitnim parametrima | — |
| **R**epudiation | Admin poriče akciju | `admin_audit_write` u svakoj admin RPC funkciji | G9 (niko ne gleda logove) |
| **I**nfo disclosure | IDOR između workspace-ova, keširanje privatnog HTML-a | RLS, `is_member`, `no-store` | — |
| **D**oS | Lažne rezervacije zauzmu sve stolove, slanje mejlova na tuđe adrese, zip-bomba | rate limit (fail-open!), zip guard | **G1** |
| **E**levation | Korisnik postane admin, chef postane owner | `role_escalation_guards`, `admin_require`, step-up | — |

### Top 10 pretnji (verovatnoća × šteta, 1–5)

| # | Pretnja | V | Š | Skor | Status |
|---|---|---|---|---|---|
| 1 | Bot zauzme sve stolove lažnim rezervacijama ili šalje spam preko Resend-a | 4 | 3 | 12 | **otvoreno (G1)** |
| 2 | Credential stuffing sa procurelim lozinkama | 4 | 3 | 12 | delimično (G2) |
| 3 | Ukradeni refresh token radi i posle 7 dana | 2 | 4 | 8 | delimično (G3) |
| 4 | Ranjiva npm zavisnost (supply chain) | 3 | 4 | 12 | audit postoji; nema auto PR-ova (G6) |
| 5 | IDOR / greška u novoj RLS politici | 2 | 5 | 10 | RLS i advisor; zadržati u CI |
| 6 | XSS → krađa sesije | 1 | 5 | 5 | strogi CSP |
| 7 | Curenje tajne u repo | 2 | 5 | 10 | gitleaks i secretlint |
| 8 | Lažni Paddle webhook → besplatan plan | 1 | 4 | 4 | potpis |
| 9 | Napad na admin panel | 1 | 5 | 5 | 404, MFA, step-up |
| 10 | Napad ostane neprimećen (nema alarma) | 3 | 3 | 9 | **otvoreno (G9)** |

---

## 2. Autentifikacija i sesije

Lozinke hešira Supabase Auth (bcrypt). Argon2id ne treba uvoditi jer bi to značilo sopstveni auth: veći
rizik, a nikakva dobit. MFA, rate limit, kolačići (`HttpOnly`, `Secure`, `SameSite=Lax`, koje postavlja
`@supabase/ssr`), rotacija refresh tokena i reset bez otkrivanja da li nalog postoji su već na mestu.

### G2 — procurele lozinke (P1)
1. **Rizik:** korisnik postavi lozinku koja je već u bazi procurelih. Rate limit tada ne pomaže, jer napadač pogodi iz prvog ili drugog pokušaja.
2. **Konfiguracija:** Supabase Dashboard → Authentication → Attack Protection (u starijem UI-ju: Providers → Email) → **Prevent use of leaked passwords** = ON. Advisor potvrđuje da je trenutno isključeno. Opcija je dostupna na Pro planu i višim.
3. **Performanse:** nema uticaja na prijavu. Provera ide samo pri registraciji i promeni lozinke (k-anonymity upit ka HIBP-u).
4. **Test:** registracija sa `Password1234!` treba da vrati grešku. Proveri da `components/auth/RegisterForm.tsx` prikazuje razumljivu poruku za `weak_password`. Ako ne prikazuje, mapiraj kod u `lib/auth/errors.ts`.

### G3 — pravo vremensko ograničenje sesije (P1)
1. **Rizik:** `lib/auth/session-policy.ts` sam kaže: *„a stolen refresh token still works against the Auth API"*.
2. **Konfiguracija:** Dashboard → Authentication → Sessions → **Time-box user sessions = 168h** (isto kao `SESSION_MAX_AGE_S`). Opciono **Inactivity timeout = 24h–72h**. Pro plan.
3. **Performanse:** 0.
4. **Test:** prijavi se, pa u SQL-u pomeri `auth.sessions.created_at` test sesije za 8 dana unazad. Sledeći refresh treba da vrati 400 i preusmerenje na `/login`.

---

## 3. Autorizacija

Već je deny-by-default: `classifyRoute` tretira neklasifikovane rute kao `auth`, RLS je na svim tabelama, a
admin RPC funkcije zovu `admin_require(role)`. Proverio sam SQL-om: od 118 `SECURITY DEFINER` funkcija koje
`authenticated` sme da izvrši, **sve** proveravaju pozivaoca (`auth.uid()`, `is_member`, `admin_require`,
`schedule_scope`). Šest funkcija dostupnih anonimnim korisnicima su namerno javne: rezervacije, javni
raspored preko share tokena, objavljeni alergeni, `app_public_settings` i `mfa_satisfied`.

**Preporuka (P2, 0 ms):** dodaj ovaj upit kao test u CI ili kao nedeljni ručni pregled. Treba da vrati 0 redova:

```sql
-- Any SECURITY DEFINER callable by clients must check the caller.
select p.proname
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef
  and has_function_privilege('authenticated', p.oid, 'execute')
  and pg_get_functiondef(p.oid) !~* 'auth\.uid\(\)|is_member|admin_require|admin_has|is_app_admin|schedule_scope|mfa_satisfied|app_request_gate'
  and p.proname not in ('public_reservation_venue','public_reservation_venues','published_recipe_allergens','schedule_public');
```

---

## 4. Validacija ulaza i injekcije

Svaka API ruta prolazi kroz Zod `safeParse`. Upiti idu preko PostgREST-a i RPC-a, dakle parametrizovano,
bez ručnog SQL-a. Nema `exec`/`child_process` nad korisničkim ulazom. `dangerouslySetInnerHTML` postoji samo
u `components/seo/JsonLd.tsx`, i tamo se `<`, `&`, `U+2028` i `U+2029` ispravno escape-uju. HTML u unsubscribe
stranici dobija samo token koji je prošao verifikaciju i `encodeURIComponent`. SSRF: jedini fetch-evi idu
na fiksne hostove (Paddle, Google, Resend), bez URL-a od korisnika. Path traversal: nema pisanja na disk
(Vercel), a imena fajlova u `Content-Disposition` su iz datuma i validiranih parametara.

**Ništa za dodavanje.** Kada uvodiš novu rutu, šablon je `requireApiUser` → `readJsonBody` → `schema.safeParse` → RPC.

---

## 5. HTTP zaglavlja i browser zaštita

### G4 — COOP (P1)
1. **Rizik:** bez COOP-a, stranica koju je otvorio tvoj sajt (ili koja je otvorila tvoj sajt) zadržava `window.opener` referencu. To omogućava XS-Leaks i tabnabbing.
2. **Kod** (`lib/security/headers.ts`):
   ```ts
   export const BASE_SECURITY_HEADERS = [
     { key: "X-Content-Type-Options", value: "nosniff" },
     { key: "X-Frame-Options", value: "DENY" },
     { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
     { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
     // allow-popups: Paddle checkout may open PayPal/3-DS popups that need window.opener.
     { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
   ] as const;
   ```
   **Ne koristi** `same-origin`, jer bi pokvarilo PayPal popup u Paddle checkout-u. **Ne dodaji** COEP `require-corp`, jer bi blokirao Paddle i OpenStreetMap iframe.
3. **Performanse:** 0.
4. **Test:** `curl -sI https://<domen>/ | grep -i cross-origin-opener`. Zatim jedna sandbox kupovina sa PayPal-om i jedna sa 3-DS test karticom.

### G7 — CORP na API odgovorima (P2)
`Cross-Origin-Resource-Policy: same-origin` treba staviti **samo** na `/api/*`. Globalno bi blokiralo slike
iz mejlova u webmail klijentima (Outlook.com učitava `<img>` cross-origin). U `middleware.ts`, unutar `finish`:

```ts
if (adminPath || pathname.startsWith("/api/")) {
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Cross-Origin-Resource-Policy", "same-origin");
}
```
Test: `curl -sI https://<domen>/api/billing/entitlements` treba da sadrži `cross-origin-resource-policy: same-origin`.
Izuzetak je `/api/webhooks/paddle`, ali njega poziva server, ne browser, pa CORP na njega ne utiče.

**CORS:** Next API nema CORS zaglavlja, što je ispravno (samo isti origin). Edge Functions imaju
`ALLOWED_ORIGINS` allowlist. **CSRF:** Origin provera, `SameSite=Lax` i allowlist za Server Actions.
Ništa za dodavanje.

---

## 6. TLS i transport

Na Vercelu i Supabase-u ovo je upravljano: TLS 1.2+/1.3, HTTP/2 i HTTP/3, automatski sertifikati, OCSP i
redirect sa HTTP na HTTPS. HSTS preload zaglavlje već postoji.
- **Jedini ručni korak:** ako domen još nije na hstspreload.org, prijavi ga tek kad si siguran da su **svi**
  poddomeni na HTTPS-u. Uklanjanje sa liste traje mesecima.
- Konekcija ka bazi: Supabase klijenti idu preko HTTPS-a ka PostgREST-u. Direktnu Postgres konekciju aplikacija ne koristi.
- Test: `curl -sI http://<domen>` → 308 na https. Pa `nmap --script ssl-enum-ciphers -p 443 <domen>` ili SSL Labs → očekivano A/A+.

---

## 7. Rate limiting i anti-bot

Postojeće stanje je dobro: limiter je distribuiran (Postgres RPC), ključevi su HMAC, auth je `failClosed`,
a ulogovani korisnik ima 120 zahteva/min na API-ju.

### G1 — javna forma za rezervaciju (P1) ← najvažniji nalaz
1. **Rizik:** `createTableReservation` je javna (bez prijave) i šalje mejl na **adresu koju unese posetilac**.
   Limiti su 10/h po IP-u i 5/h po mejlu, i oba su **fail-open**. Sa malim botnetom (svaki IP ima svojih 10/h):
   - lažne rezervacije zauzmu sve stolove, pa pravi gosti dobijaju „Ovaj sto je upravo zauzet" (poslovni DoS za restoran koji ti plaća pretplatu);
   - mejlovi sa tvog domena idu na proizvoljne adrese, što kvari reputaciju domena u Resend-u (spam prijave dovode do suspenzije naloga, pa nestaju i mejlovi za reset lozinke).
2. **Kod.** Turnstile je besplatan i nevidljiv za ~99 % ljudi. Ne treba nova biblioteka, samo `fetch`.

   `lib/security/turnstile.ts`:
   ```ts
   import "server-only";

   const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

   /** Server-side Turnstile check. Fails closed in production when the secret is missing. */
   export async function verifyTurnstile(token: unknown, ip: string | null): Promise<boolean> {
     const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
     if (!secret) return process.env.NODE_ENV !== "production";
     // Cloudflare documents a 2048-char maximum token length.
     if (typeof token !== "string" || token.length === 0 || token.length > 2048) return false;
     const body = new URLSearchParams({ secret, response: token });
     if (ip) body.set("remoteip", ip);
     try {
       const res = await fetch(VERIFY_URL, { method: "POST", body, signal: AbortSignal.timeout(3000) });
       const data = (await res.json()) as { success?: boolean };
       return data.success === true;
     } catch {
       return false;
     }
   }
   ```

   `lib/floor/reservation-actions.ts`. Proveri pre rate limita, da botovi ne troše tuđe kvote:
   ```ts
   const IP_LIMIT: RateLimitRule = { bucket: "reservation:ip", limit: 10, windowSeconds: 3600, failClosed: true };
   const EMAIL_LIMIT: RateLimitRule = { bucket: "reservation:email", limit: 5, windowSeconds: 3600, failClosed: true };
   // ...
   const ip = clientIp(await headers());
   if (!(await verifyTurnstile((input as { turnstileToken?: unknown })?.turnstileToken, ip))) {
     return actionError("FORBIDDEN", "Provera nije uspela. Osveži stranicu i pokušaj ponovo.");
   }
   ```
   `failClosed` ovde ništa ne košta: ako baza ne radi, ni sam RPC za rezervaciju ne može da uspe.

   Klijent (`components/floor/PublicReservations.tsx`): učitaj `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit`
   preko `next/script` sa `nonce={useNonce()}` (`components/security/NonceProvider`), pozovi
   `window.turnstile.render(el, { sitekey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY, action: "reservation", callback: setToken })`
   i pošalji `turnstileToken` uz ostala polja. Posle svakog slanja pozovi `turnstile.reset()`, jer je token jednokratan.

   CSP (`lib/security/csp.ts`): dodaj `https://challenges.cloudflare.com` u `frame-src`. Za `script-src` je
   dovoljan nonce, pošto `strict-dynamic` ionako ignoriše listu hostova.

   `.env.example`: `NEXT_PUBLIC_TURNSTILE_SITE_KEY=` i `TURNSTILE_SECRET_KEY=`.
3. **Performanse:** widget se učitava asinhrono (~30 KB, samo na `/rezervacije`). Server dodaje jedan
   `siteverify` poziv od ~50–150 ms, ali **samo pri slanju** forme, ne pri svakom zahtevu.
4. **Test:** Cloudflare objavljuje test ključeve. Sitekey `1x00000000000000000000AA` uvek prolazi, a
   `2x00000000000000000000AB` uvek pada. Secret `1x0000000000000000000000000000000AA` uvek prolazi, a
   `2x0000000000000000000000000000000AA` uvek pada. Dodaj test u `tests/` sa mock-ovanim `fetch`-om:
   bez tokena se vraća `FORBIDDEN`, sa tokenom se poziva RPC.

### G8 — CAPTCHA za auth (P2)
Supabase ima ugrađenu Turnstile podršku: Dashboard → Authentication → Attack Protection → Enable CAPTCHA →
Turnstile. Posle toga **svaki** `signUp`, `signInWithPassword`, `signInWithOtp` i `resetPasswordForEmail`
mora da prosledi `options: { captchaToken }`, inače pada. Uključi tek kad su **sve** forme (login,
registracija, forgot, 2FA tok i admin login) dorađene. Postojeći `failClosed` limiti već dobro pokrivaju
auth, pa je ovo P2.

### Cloudflare ispred Vercela?
**Ne preporučujem.** Dupli proxy kvari `x-real-ip` (pa i ceo rate limiter) i keširanje, a Vercel već ima
DDoS zaštitu. Ako ti treba WAF, koristi **Vercel Firewall** (custom pravila i Attack Challenge Mode u
dashboard-u), bez promene koda.

---

## 8. Upload fajlova

Već urađeno: ograničen `Content-Length` (5 MB plus zaglavlje), zip guard (broj fajlova, ukupna veličina posle
raspakivanja, odbijen zip64), magic bytes za XLSX i CSV, najviše 2000 redova. Fajlovi se ne čuvaju, samo se
parsiraju u memoriji, tako da nema web root-a, nasumičnih imena ni zasebnog domena. ClamAV ne treba jer se
fajl nikad ne servira nazad. Excel formule se ne izvršavaju (exceljs čita vrednosti).

**CSV/Formula injection u izvozima (provera, P2):** ako izvoz u XLSX/CSV (waste, normativi, admin CSV) upisuje
tekst koji je uneo korisnik (naziv sastojka i sl.), ćelija koja počinje sa `=`, `+`, `-`, `@`, tabom ili CR
izvršava se kao formula u Excel-u. Za CSV je zaštita prefiks `'`:

```ts
/** OWASP CSV injection: neutralise cells Excel would evaluate as formulas. */
export const csvSafe = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
```
Proveri `lib/admin/csv.ts` i `lib/exports/*`. Ako već postoji slična funkcija, ništa ne radi. Ovo nisam proverio.

---

## 9. Podaci i tajne

- Tajne su u env-u, `.env.local` je u `.gitignore`, gitleaks i secretlint rade u CI-u i pre commit-a. ✅
- AES-GCM za Google refresh token (`GOOGLE_TOKEN_KEY`). ✅
- **Rotacija (proces, ne kod):** jednom godišnje ili odmah posle incidenta. Redosled: `SUPABASE_SERVICE_ROLE_KEY`
  (Supabase → API → JWT keys / rotate), `PADDLE_API_KEY`, `PADDLE_WEBHOOK_SECRET`, `RESEND_API_KEY`,
  `GOOGLE_OAUTH_CLIENT_SECRET`. **Ne rotiraj** `RATE_LIMIT_HMAC_KEY` (resetuje limite) ni `MARKETING_UNSUBSCRIBE_SECRET`
  (pokvari stare linkove) bez razloga. `GOOGLE_TOKEN_KEY` zahteva ponovno šifrovanje postojećih tokena.
- **Backup:** Supabase pravi dnevni backup na Pro planu (PITR je dodatak). **Jednom kvartalno testiraj vraćanje**:
  napravi Supabase branch ili novi projekat iz backup-a i proveri da se aplikacija diže na njemu.
- **GDPR:** brisanje naloga i admin GDPR export/delete već postoje, IP-jevi u rate limit tabeli su HMAC.
  Proveri koliko dugo se čuvaju `login_events` (IP, user agent) i dodaj čišćenje starijih od 90 dana ako ne postoji.

---

## 10. Baza podataka

Supabase: baza nije javno dostupna na 5432 bez lozinke, aplikacija koristi PostgREST sa RLS-om, pooling je
Supavisor. Indeksi za RLS su sređeni u `20270125`–`20270127` perf migracijama.

### G5 — `search_path` na 8 funkcija (P2)
Sve su `SECURITY INVOKER` (proverio sam), pa je rizik nizak, ali je popravka trivijalna. Koristim
`public, pg_temp` umesto `''`, jer dve funkcije referišu tabele bez imena šeme.

`supabase/migrations/20270128120000_fixed_search_path.sql`:
```sql
-- Advisor 0011: pin search_path so a schema planted earlier in the path cannot shadow objects.
alter function public.set_updated_at() set search_path = public, pg_temp;
alter function public.bump_row_version() set search_path = public, pg_temp;
alter function public.enforce_recipe_item_same_venue() set search_path = public, pg_temp;
alter function public.workspace_role_rank(text) set search_path = public, pg_temp;
alter function public.calc_unit_family(text) set search_path = public, pg_temp;
alter function public.calc_to_base(numeric, text) set search_path = public, pg_temp;
alter function public.normalize_quantity_to_price_unit(numeric, text, text) set search_path = public, pg_temp;
alter function public.calc_line_cost(numeric, text, numeric, text, numeric) set search_path = public, pg_temp;
```
**Performanse:** 0. Ali pažnja: `calc_*` funkcije mogu biti `IMMUTABLE`/`SQL`, i postavljanje `search_path`
sprečava njihovo inline-ovanje u upit. Pre i posle izmeri `explain analyze` na upitu za trošak recepta.
Ako se uspori, za te funkcije ostavi kako jeste, jer su invoker funkcije bez pristupa tuđim podacima.
**Test:** `get_advisors security` više ne prijavljuje `function_search_path_mutable`.

Advisor INFO „RLS enabled, no policy" za `billing_archive*` i `tenant_private.auth_rate_limits` je **namerno**
(deny-all, pristup samo preko service role ili definer funkcija). Ništa ne treba.

---

## 11. Zavisnosti i supply chain

Postoji: pnpm lockfile i `--frozen-lockfile`, `pnpm audit --prod` blokira, CodeQL, gitleaks, akcije zakucane na SHA.

### G6 — Dependabot (P2)
`.github/dependabot.yml`:
```yaml
version: 2
updates:
  - package-ecosystem: npm   # Dependabot reads pnpm-lock.yaml under the npm ecosystem.
    directory: /
    schedule: { interval: weekly }
    open-pull-requests-limit: 5
    groups:
      minor-and-patch:
        update-types: [minor, patch]
  - package-ecosystem: github-actions   # keeps the SHA pins current
    directory: /
    schedule: { interval: monthly }
```
Uključi i GitHub → Settings → Code security → **Dependabot alerts + security updates** i **Secret scanning push protection**.
SBOM ti treba samo ako ga kupac traži. Nisam siguran koji CycloneDX alat najpouzdanije čita `pnpm-lock.yaml` na pnpm 9, pa to proveri pre uvođenja.
Semgrep ne dodavati, jer CodeQL security-extended već pokriva istu klasu grešaka. Trivy ne treba jer nema kontejnera.

---

## 12. Infrastruktura

Nema VPS-a ni Docker-a (Vercel i Supabase), pa firewall, fail2ban, SSH, non-root kontejneri i OS update-i
**ne važe za tebe**. Odgovarajuće kontrole za ovaj stack su:
- **Vercel:** 2FA na nalogu i svim članovima tima. Deployment Protection na preview deploy-ima (preview koristi
  pravu bazu ako ima iste env varijable!). Production env varijable označene kao *Sensitive*.
- **Supabase:** 2FA na nalogu. Network Restrictions (Settings → Database) da dozvoljavaju samo tvoju IP adresu za direktan Postgres
  (aplikacija ga ne koristi, PostgREST nije pogođen). SSL Enforcement = ON.
- **GitHub:** branch protection na `main` (obavezan CI, bez force push-a).
- **Paddle / Resend / Google Cloud:** 2FA, API ključevi sa minimalnim opsegom.

---

## 13. Logovanje, monitoring, odgovor na incident

Logovi su već strukturirani bez tajni (`console.error("[rate-limit]", bucket, code)`), a Sentry radi scrub.

### G9 — alarmi (P2)
Logovi postoje, ali niko ne dobija obaveštenje. Bez novog koda:
- **Sentry → Alerts:** (a) broj issue-a > 20 za 5 min; (b) novi issue sa tagom `level:error` na `/api/webhooks/paddle`.
- **Vercel → Observability / Log Drains** (ili ručna pretraga): alarm kada je broj `429` ili `401` > X/min, i kada se pojavi `[rate-limit] ... denied` (znači da limiter ne radi, pa se login odbija svima).
- **Supabase → Reports → Auth:** nagli skok neuspelih prijava.
- Admin panel već ima `admin_system_health` i `login_events`. Pogledaj ih jednom nedeljno.

### Incident response (1 strana)
1. **Otkrij i proceni** (≤ 15 min): šta je pogođeno, od kada, da li napad još traje (Sentry, Vercel logovi, `admin_list_audit`).
2. **Izoluj:** Vercel → Attack Challenge Mode ON. Uključi maintenance iz admin panela (`admin_set_maintenance`).
   Suspenduj kompromitovane naloge (`admin_suspend_account`).
3. **Rotiraj** tajne iz odeljka 9 koje su mogle da procure. Odjavi sve sesije pogođenih korisnika
   (`auth.admin.signOut(userId, 'global')`).
4. **Obavesti:** ako su procureli lični podaci, rok za prijavu Povereniku po ZZPL (Srbija) i GDPR-u je **72 h**,
   a korisnicima „bez nepotrebnog odlaganja". Paddle obavesti ako je pogođeno plaćanje.
5. **Post-mortem** u `docs/security/incidents/YYYY-MM-DD.md`: vremenska linija, uzrok, šta je popravljeno, koji test sada hvata ponavljanje.

---

## 14. Performanse bez gubitka bezbednosti

Postojeći troškovi po zahtevu (procena, nije mereno):

| Kontrola | Gde | Dodatno kašnjenje | Napomena |
|---|---|---|---|
| CSP nonce + zaglavlja | middleware | < 0,1 ms | `randomUUID` i spajanje stringova |
| `getClaims` (JWT lokalno) za Flight i API | middleware | ~0–1 ms | samo `getUser` za HTML navigacije (mrežni poziv) |
| `getUser` za HTML navigaciju | middleware | ~20–60 ms | najveći trošak, ali neophodan za opoziv sesije. Ne dirati. |
| `admin_me` RPC | samo `/admin` | ~10–30 ms | prihvatljivo |
| `auth_rate_limit_hit` RPC | svaki `/api/*` poziv | ~5–30 ms | jedan upit u bazu. Na 1000 korisnika dnevno je zanemarljivo. |
| Turnstile `siteverify` (G1) | samo slanje rezervacije | ~50–150 ms | jednom po formi |
| COOP/CORP (G4, G7) | — | 0 | |

- **Keširanje:** `no-store` na privatnim rutama je ispravno. Javni sadržaj (`/`, `/premium`, blog) sme na CDN.
  Ništa privatno ne ide bez `private`.
- **Kompresija / BREACH:** Vercel radi Brotli. BREACH zahteva da napadač ubaci tekst u isti odgovor u kom je
  tajna. CSRF tokeni ne postoje (koristi se Origin provera), a nonce je nov u svakom zahtevu, pa je rizik zanemarljiv.
- **Merenje:** `docs/perf/` već ima Lighthouse baseline. Za API:
  `npx autocannon -c 20 -d 30 -H "Cookie: <test sesija>" https://<preview>/api/billing/entitlements`
  pre i posle svake promene. Gledaj p99, ne prosek.

---

## 15. Testiranje

### Ručna checklist (napadi koje treba probati na **preview ili staging** okruženju, nikad na produkciji)
- [ ] **IDOR:** kao korisnik A uzmi `id` recepta, porudžbine ili PDF-a korisnika B → `GET /api/purchase-orders/<B-id>/pdf` mora da vrati 404/403.
- [ ] **Eskalacija uloge:** kao `chef` pošalji RPC koji menja ulogu u `workspace_members` → greška.
- [ ] **Admin:** `/admin` bez prijave i kao običan korisnik → 404 (ne 403).
- [ ] **CSRF:** `curl -X POST https://<host>/api/billing/portal -H "Origin: https://evil.example" -H "Cookie: …"` → 403.
- [ ] **Open redirect:** `/login?next=//evil.example` i `/login?next=https://evil.example` → posle prijave se ostaje na sajtu.
- [ ] **XSS:** naziv sastojka `<img src=x onerror=alert(1)>` i `"><svg onload=alert(1)>` → prikazuje se kao tekst. U konzoli se vidi CSP blokada, ne izvršavanje.
- [ ] **Brute force:** 31 neuspešna prijava sa istog IP-a za 10 min → 429.
- [ ] **Upload:** zip-bomba preimenovana u `.xlsx`, `.exe` preimenovan u `.csv`, fajl od 6 MB → odbijeno.
- [ ] **Webhook:** POST na `/api/webhooks/paddle` bez potpisa ili sa izmenjenim body-jem → 400/401.
- [ ] **Rezervacija (posle G1):** POST bez Turnstile tokena → FORBIDDEN.
- [ ] **Sesija:** posle odjave, stari `sb-*-auth-token` kolačić ubačen ručno ne sme da otvori `/dashboard`.

### Automatizovano
- **OWASP ZAP baseline** (pasivan, bezbedan i za produkciju), jednom mesečno ili kao ručno pokrenut CI job:
  ```powershell
  docker run --rm -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t https://<domen> -I
  ```
- **nuclei** samo na preview URL-u: `nuclei -u https://<preview> -severity medium,high,critical`.
- CI već ima CodeQL, gitleaks i `pnpm audit`. Dodaj SQL upit iz odeljka 3 kao test kada bude aktivan Supabase job u CI-u
  (trenutno je zakomentarisan u `ci.yml`).
- Za svaku popravku dodaj regresioni test u `tests/*.test.mjs` (obrazac već postoji, npr. `safe-redirect.test.mjs`, `body-size.test.mjs`).

---

## 30-dnevni plan

| Nedelja | Zadaci |
|---|---|
| **1** | G2 i G3 (dashboard, 10 min). G4 COOP + sandbox test plaćanja sa PayPal-om i 3-DS. Uključi 2FA na Vercel, Supabase, GitHub, Paddle, Resend i Google nalozima. |
| **2** | G1 Turnstile na rezervacijama + test. Provera CSV injection u izvozima (odeljak 8). |
| **3** | G5 migracija na Supabase branch-u → `explain analyze` → produkcija. G6 Dependabot. G7 CORP. Branch protection na `main`. |
| **4** | G9 alarmi. Prvi ZAP baseline. Ručna checklist iz odeljka 15. Test vraćanja iz backup-a. Odluka o G8 (auth CAPTCHA). |

## Go-live checklist

- [ ] Advisor `security`: bez WARN-a osim `authenticated_security_definer_function_executable` (namerno, provereno) i `extension_in_public`
- [ ] Leaked password protection = ON, Time-box sessions = 168h
- [ ] `curl -sI` na produkciji: CSP sa nonce-om, HSTS, COOP, nosniff, XFO, Referrer-Policy, Permissions-Policy
- [ ] `RATE_LIMIT_HMAC_KEY` (≥ 32 karaktera), `PADDLE_WEBHOOK_SECRET`, `TURNSTILE_SECRET_KEY` postavljeni u Production env
- [ ] `PADDLE_ENVIRONMENT=live` i `NEXT_PUBLIC_PADDLE_ENVIRONMENT=live` (oba!), live client token
- [ ] Preview deploy-i iza Deployment Protection ili sa odvojenom bazom
- [ ] 2FA na svim nalozima provajdera, branch protection na `main`
- [ ] CI zelen: lint, typecheck, test, build, audit, gitleaks, CodeQL
- [ ] ZAP baseline bez High nalaza
- [ ] Sentry alarmi aktivni i testirani (namerno izazvana greška stiže na mejl)
- [ ] Backup postoji i jednom je vraćen
- [ ] Incident plan (odeljak 13) je zapisan i zna se ko ga sprovodi
