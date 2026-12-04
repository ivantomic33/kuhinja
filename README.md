# TreuPlate

TreuPlate je web aplikacija (PWA) za profesionalne kuhinje i restorane. Na jednom
mestu vode se sastojci i nabavne cene, recepti i trošak porcije, zalihe,
narudžbenice dobavljačima, otpad, HACCP, alergeni, smene i raspored rada.
Radi u pregledaču, može da se instalira na telefon i deo podataka radi offline.

- **Paket:** `treuplate` · verzija `0.1.0` · privatni repozitorijum
- **Jezik interfejsa:** srpski (latinica)
- **Naplata:** Paddle Billing (Free, Pro, Business)

---

## Sadržaj

1. [Status projekta](#status-projekta)
2. [Funkcije](#funkcije)
3. [Paketi i ograničenja](#paketi-i-ograničenja)
4. [Stack](#stack)
5. [Arhitektura i bezbednost](#arhitektura-i-bezbednost)
6. [Struktura foldera](#struktura-foldera)
7. [Lokalno pokretanje](#lokalno-pokretanje)
8. [Promenljive okruženja](#promenljive-okruženja)
9. [Skripte](#skripte)
10. [Testovi i CI](#testovi-i-ci)
11. [Deploy u produkciju](#deploy-u-produkciju)
12. [Lista pre objave](#lista-pre-objave)
13. [Ostalo](#ostalo)

---

## Status projekta

Stanje na dan 4. decembra 2026:

| Provera | Rezultat |
| --- | --- |
| `pnpm typecheck` | prolazi |
| `pnpm lint` | prolazi |
| `pnpm test` | 51/51 testova prolazi |
| `pnpm build` | prolazi (jedino upozorenje dolazi iz Sentry/OpenTelemetry paketa) |
| `pnpm pkg:audit` | 12 nalaza nivoa *moderate*, nijedan *high* |
| TODO / FIXME u kodu | nema |

Kod je funkcionalno završen. Za objavu ostaju pravni dokumenti, podaci o firmi
i podešavanje produkcijske infrastrukture. Detalji su u
[Listi pre objave](#lista-pre-objave).

---

## Funkcije

### Javni deo (bez prijave)

| Putanja | Sadržaj |
| --- | --- |
| `/` | Početna (landing) strana sa prikazom aplikacije, cenovnikom i pozivom na probni period |
| `/kako-poceti` | Vodič za prve korake |
| `/premium` | Cenovnik i poređenje paketa (cene iz Paddle kataloga, mesečno i godišnje) |
| `/faq` | Česta pitanja |
| `/pravila-koriscenja`, `/privatnost`, `/povracaj-novca` | Pravni dokumenti (`/terms` i `/privacy` preusmeravaju ovde) |
| `/r/[token]` | Javno deljen raspored rada (`noindex`) |
| `/invite/[token]` | Prihvatanje pozivnice u tim |
| `/odrzavanje` | Strana za režim održavanja |
| `/~offline` | Offline strana PWA aplikacije |

SEO je pokriven kanonskim URL-ovima, Open Graph i Twitter slikama, strukturiranim
podacima, `sitemap.xml` i `robots.txt`.

### Nalog

- Registracija i prijava e-poštom ili preko Google naloga
- Zaboravljena lozinka i reset lozinke
- Cloudflare Turnstile CAPTCHA i rate limit na prijavi, registraciji i resetu
- Prihvatanje pravnih dokumenata pri registraciji, uz evidenciju verzije
- Brisanje naloga, uz prethodno zaustavljanje Paddle pretplate

### Aplikacija (posle prijave)

| Modul | Putanja | Šta radi |
| --- | --- | --- |
| Kontrolna tabla | `/dashboard` | Pozdrav, KPI kartice, dnevni pregled (*daily brief*) sa upozorenjima, otvorene narudžbenice |
| Sastojci | `/ingredients` | Sastojci, jedinice, nabavna cena, procenat otpada, efektivna cena, istorija cena |
| Recepti | `/recipes` | Recepti, trošak porcije, prodajna cena, food cost i alarm za food cost |
| Skaliranje | `/scaler` | Preračun količina recepta za drugi broj porcija |
| Normativi | `/normativi` | Računovodstveni normativi sa izvozom |
| Alergeni | `/allergens` | Alergeni po sastojku i matrica alergena po receptu, uz izvoz |
| Skladište | `/skladiste` | Zalihe, otpis, dopuna, inventura, pokreti zaliha i upozorenja o niskim zalihama |
| Trebovanje | `/trebovanje` | Trebovanje iz kuhinje koje se pretvara u narudžbenicu |
| Narudžbenice | `/purchase-orders` | Narudžbenice po dobavljaču (nacrt, poslato, primljeno), PDF i atomičan prijem robe koji ažurira zalihe i cene |
| Otpad | `/otpad` | Evidencija otpada sa izvozom u CSV, PDF i XLSX |
| HACCP | `/haccp` | HACCP evidencije i granice, sa izvozom |
| Smena | `/shift` | Šabloni kontrolnih lista za smenu, čekiranje po stavci, tajmeri |
| Raspored | `/raspored` | Nedeljni raspored rada, analiza pokrivenosti, zahtevi za odsustvo i javni link |
| Recenzije | `/recenzije` | Povezivanje Google Business profila i upozorenje na lošu recenziju |
| Uvoz | `/uvoz` | Uvoz sastojaka iz Excel šablona i uvoz prodaje iz POS sistema |
| Obaveštenja | `/notifications` | Obaveštenja u aplikaciji |
| Podrška | `/podrska` | Tiketi za podršku |
| Tutorijal | `/tutorijal` | Uputstvo kroz aplikaciju |
| Premium | `/premium` | Izbor i promena paketa |
| Podešavanja | `/settings` | Nalog, restoran, tim (članovi i uloge), paket i naplata, opasna zona |

Ostale osobine:

- **PWA i offline:** servisni radnik (Serwist), keš recepata u IndexedDB i red izmena koji se šalje kad se veza vrati (posle 5 neuspeha zapis ide u `dead_letter`)
- **Realtime:** prikazi zaliha dele jedan Supabase Realtime kanal po lokalu
- **Konflikti:** izmene sastojaka i recepata koriste verziju reda; zastarela izmena dobija HTTP 409 i dugme za osvežavanje
- **Više lokala i tim:** članstvo u lokalu, pozivnice i uloge (u zavisnosti od paketa)

### Admin panel (`/admin`)

Odvojen panel za vlasnika servisa, sa obaveznom 2FA i *step-up* potvrdom za osetljive akcije:

| Sekcija | Namena |
| --- | --- |
| Statistika | Pregled korisnika, prihoda i aktivnosti |
| Korisnici | Pretraga i upravljanje korisnicima, ručna dodela paketa |
| Paketi | Pretplate i neuspele Paddle naplate |
| Kampanje | Marketinški e-mailovi (samo korisnicima sa saglasnošću, uz odjavu jednim klikom) |
| Obaveštenja | Baneri i obaveštenja u aplikaciji |
| Održavanje | Uključivanje režima održavanja sa odbrojavanjem |
| Tiketi | Tiketi podrške |
| Dnevnik | Dnevnik admin akcija |
| Pristup / Admini | Pozivanje drugih admina |
| Sistem | Stanje sistema i upozorenja (Telegram i e-mail preko cron rute) |

---

## Paketi i ograničenja

Jedini izvor istine je [`lib/plan/entitlements.ts`](lib/plan/entitlements.ts).
Marketinški tekst paketa je u [`lib/billing/tiers.ts`](lib/billing/tiers.ts).

| | Free | Pro | Business |
| --- | --- | --- | --- |
| Recepti | 10 | neograničeno | neograničeno |
| Sastojci | 25 | neograničeno | neograničeno |
| Stavke na zalihama | 15 | neograničeno | neograničeno |
| Šabloni smene | 1 | neograničeno | neograničeno |
| Paralelni tajmeri | 2 | neograničeno | neograničeno |
| Članovi tima | 1 | 10 | 25 |
| Lokacije | 1 | 1 | neograničeno |
| Kalkulator troška, praćenje zaliha, dnevni pregled, offline recepti | da | da | da |
| Istorija cena, alarm i odstupanje food cost-a | — | da | da |
| Alergeni, HACCP, otpad, normativi, uvoz iz POS-a | — | da | da |
| Otpis, dopuna, inventura, upozorenja o zalihama, narudžbenice | — | da | da |
| Raspored i analiza rasporeda, Google recenzije, PDF lista pripreme | — | da | da |
| Uloge, PDF/Excel izveštaji, revizija pokreta zaliha, zahtevi za odsustvo | — | — | da |

- Probni period za Pro traje **14 dana** (samo za korisnike na Free paketu).
- Stari paketi se automatski mapiraju: Starter → Pro, Team/Advanced → Business.
- Pretplata u kašnjenju (`past_due`) ima kratak dodatni pristup, a otkazana zadržava pristup do kraja plaćenog perioda.
- Limiti se proveravaju na serveru, a triggeri u bazi su dodatna zaštita.

---

## Stack

- **Frontend:** Next.js 15 (App Router, Turbopack u razvoju), React 19, TypeScript
- **Stil:** Tailwind CSS 4, Lucide ikone, Inter, Framer Motion
- **Podaci:** TanStack Query (hidratacija sa servera), Zustand, IndexedDB (`idb-keyval`)
- **Backend:** Supabase (Auth, PostgreSQL sa RLS, Realtime, Edge Functions), Next.js server actions i route handleri
- **Validacija:** Zod
- **Naplata:** Paddle Billing (`@paddle/paddle-js`, `@paddle/paddle-node-sdk`)
- **PWA:** Serwist
- **Dokumenti:** `pdf-lib` za PDF, `exceljs` za Excel
- **Nadzor:** Sentry, Web Vitals ruta (`/api/vitals`), CSP izveštaji (`/api/csp-report`)
- **E-pošta:** Resend (admin upozorenja, recenzije, kampanje, narudžbenice)

---

## Arhitektura i bezbednost

```mermaid
flowchart LR
    Browser["Browser / PWA"] --> Middleware["Next.js middleware"]
    Middleware --> Action["Server action ili route handler"]
    Middleware --> Page["Server Component"]
    Action --> Supabase["Supabase Auth i PostgreSQL"]
    Page --> Supabase
    Page --> Hydration["TanStack HydrationBoundary"]
    Hydration --> Browser
    Paddle["Paddle"] -->|webhook| Webhook["/api/webhooks/paddle"]
    Webhook --> Supabase
    Cron["Scheduler"] -->|Bearer CRON_SECRET| CronRoutes["/api/cron/*"]
```

- **Rute** su podeljene na `public`, `guest` i `auth` u [`lib/auth/routes.ts`](lib/auth/routes.ts). Middleware proverava privatne HTML navigacije, a server action-i i handleri ponovo proveravaju korisnika i validiraju ulaz Zod šemom.
- **RLS** postoji na svakoj tabeli sa korisničkim podacima. Pravila vezuju red za `auth.uid()`, vlasništvo lokala ili aktivno članstvo, a upisi koriste `WITH CHECK`.
- **Servisni ključ** ostaje na serveru. RPC sa `SECURITY DEFINER` proverava identitet, obim pristupa i dozvolu.
- **CSP** je obavezujući, sa nonce-om po zahtevu. Open redirect je blokiran. Sesijski kolačić je u produkciji `Secure` i `SameSite=Lax`.
- **Rate limit** koristi HMAC ključ (`RATE_LIMIT_HMAC_KEY`); bez njega su prijava, registracija i reset odbijeni.
- **Sentry** događaji se čiste od ličnih podataka u [`lib/security/sentry-scrub.ts`](lib/security/sentry-scrub.ts).
- **Paddle webhook** je idempotentan; plaćanje se potvrđuje tek kad server dobije status od Paddle-a.
- **Migracije** idu u nove, vremenski prefiksirane fajlove u `supabase/migrations/` (trenutno 86).
- **Tajne u git-u:** `secretlint` i git hook (`scripts/install-git-hooks.mjs`) proveravaju fajlove pre commit-a.

---

## Struktura foldera

| Folder | Sadržaj |
| --- | --- |
| `app/(marketing)` | Početna i „Kako početi“ |
| `app/(auth)` | Prijava, registracija, reset lozinke |
| `app/(app)` | Privatni deo aplikacije (moduli iz tabele iznad) |
| `app/(admin)` | Admin panel, 2FA i admin pozivnice |
| `app/(legal)` | Pravni dokumenti |
| `app/api` | Route handleri: naplata, webhook, izvozi, uvoz, cron, Google recenzije, vitals |
| `components/` | UI komponente po modulima |
| `lib/` | Poslovna logika, proračuni, i18n, šeme, Supabase klijenti, offline skladište, planovi |
| `content/` | FAQ, tutorijal, podaci o pružaocu usluge, utisci za landing |
| `supabase/migrations/` | SQL migracije |
| `supabase/functions/` | Edge Functions (checkout, portal, brisanje naloga, Paddle webhook, dnevni pregled food-cost upozorenja, slanje narudžbenice) |
| `public/` | PWA manifest i verzionisane ikone |
| `assets/fonts/` | Fontovi za Open Graph slike |
| `scripts/` | PWA ikone, OG fontovi, git hookovi, provera tajni |
| `tests/` | Testovi (`node --test`) |
| `docs/marketing/` | Marketinški materijal |
| `.github/workflows/` | CI |

Smernice za dizajn su u [DESIGN.md](DESIGN.md), a istorija promena u [CHANGELOG.md](CHANGELOG.md).

---

## Lokalno pokretanje

### Preduslovi

- Node.js **22** i Git
- pnpm **9.15.0** (`npm install -g pnpm@9.15.0`)
- Supabase CLI i pokrenut Docker (`supabase --version`, `docker info`)

### Koraci

1. Instalirajte zavisnosti i kopirajte šablon okruženja:

   ```bash
   pnpm install --frozen-lockfile
   cp .env.example .env.local
   ```

   U PowerShell-u: `Copy-Item .env.example .env.local`.

2. Ako `supabase/config.toml` ne postoji, pokrenite `supabase init`. U odeljku `[auth]` podesite:

   ```toml
   site_url = "http://localhost:3000"
   additional_redirect_urls = [
     "http://localhost:3000/auth/callback?next=/login",
     "http://localhost:3000/auth/callback?next=/reset-password",
   ]
   ```

3. Pokrenite lokalni Supabase (prvo pokretanje primenjuje migracije):

   ```bash
   supabase start
   supabase status
   ```

4. U `.env.local` upišite vrednosti iz `supabase status`:

   | Promenljiva | Lokalna vrednost |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | obično `http://127.0.0.1:54321` |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | lokalni `anon` ključ |
   | `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` |
   | `SUPABASE_SERVICE_ROLE_KEY` | lokalni `service_role` ključ |
   | `RATE_LIMIT_HMAC_KEY` | nasumičnih 32+ znaka (`openssl rand -hex 32`) |

5. Generišite tipove i pokrenite aplikaciju:

   ```bash
   pnpm db:types
   pnpm dev
   ```

6. Otvorite [http://localhost:3000](http://localhost:3000) i registrujte se. Poruku za
   potvrdu naloga naći ćete u lokalnom sandučetu čiju adresu ispisuje `supabase status`.

Google prijava, Paddle, Turnstile, Resend i Google recenzije traže zasebne ključeve
(vidi sledeći odeljak). Za osnovni razvoj dovoljni su Supabase i `RATE_LIMIT_HMAC_KEY`.

---

## Promenljive okruženja

Šablon sa komentarima je [`.env.example`](.env.example). Vrednosti sa prefiksom
`NEXT_PUBLIC_` vidi browser; sve ostalo ostaje na serveru.

### Osnovno

| Promenljiva | Obavezna | Opis |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | da | Adresa Supabase projekta |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | da | Javni `anon` ključ |
| `NEXT_PUBLIC_SITE_URL` | da | Javna HTTPS adresa bez završne kose crte; build u produkciji je obavezno traži |
| `SUPABASE_SERVICE_ROLE_KEY` | da | Servisni ključ (samo server) |
| `RATE_LIMIT_HMAC_KEY` | da | Ključ za rate limit, 32+ znaka |
| `TRUSTED_IP_HEADER` | van Vercela | Zaglavlje sa IP adresom klijenta (npr. `cf-connecting-ip`) |
| `DEV_TUNNEL_HOST` | ne | Samo za razvoj preko HTTPS tunela |
| `TREUPLATE_DEPLOYMENT` | ne | `staging` za staging okruženje |

### Podaci o pružaocu usluge (prikazuju se u pravnim dokumentima)

| Promenljiva | Opis |
| --- | --- |
| `TREUPLATE_COMPANY_NAME` | Pun naziv firme |
| `TREUPLATE_COMPANY_PIB` | PIB |
| `TREUPLATE_COMPANY_REGISTRATION_NUMBER` | Matični broj |
| `TREUPLATE_COMPANY_ADDRESS` | Adresa sedišta |
| `TREUPLATE_CONTACT_EMAIL` | Kontakt e-adresa |
| `TREUPLATE_COMPANY_PHONE` | Telefon |

### Paddle

| Promenljiva | Opis |
| --- | --- |
| `PADDLE_ENVIRONMENT`, `NEXT_PUBLIC_PADDLE_ENVIRONMENT` | `sandbox` ili `live`, bez podrazumevane vrednosti |
| `PADDLE_API_KEY` | Serverski API ključ |
| `PADDLE_ACCESS_SECRET` | Tajna za pristup |
| `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN` | Klijentski token (`test_…` ili `live_…`) |
| `PADDLE_WEBHOOK_SECRET` | Tajna webhook odredišta |
| `PADDLE_PRICE_PRO_MONTHLY_ID`, `PADDLE_PRICE_PRO_YEARLY_ID` | Cene za Pro |
| `PADDLE_PRICE_ADVANCED_MONTHLY_ID`, `PADDLE_PRICE_ADVANCED_YEARLY_ID` | Cene za Business |
| `PADDLE_PRICE_PRO_MONTHLY_TRIAL_ID` | Cena sa 14-dnevnim probnim periodom |
| `NEXT_PUBLIC_PADDLE_PRICE_MONTHLY`, `NEXT_PUBLIC_PADDLE_PRICE_YEARLY` | Cene za javni cenovnik |
| `SITE_URL` | Adresa sajta za Edge Functions |

### Bezbednost i nadzor

| Promenljiva | Opis |
| --- | --- |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile; u produkciji bez njih prijava i registracija ne rade. CAPTCHA u Supabase Dashboard-u mora ostati **isključena** |
| `NEXT_PUBLIC_SENTRY_DSN` | Sentry (opciono) |
| `SENTRY_TRACES_SAMPLE_RATE`, `NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` | Udeo praćenja performansi, 0–1 (podrazumevano 0.1) |
| `ALLOWED_ORIGINS`, `CORS_ALLOW_LOCALHOST` | CORS za Edge Functions (`supabase secrets set`) |

### E-pošta, cron i integracije

| Promenljiva | Opis |
| --- | --- |
| `RESEND_API_KEY` | Resend ključ (verifikovan domen pošiljaoca) |
| `SMTP_URL` / `EMAIL_PROVIDER_URL` | Alternativa za Resend kod slanja e-pošte timu i narudžbenica |
| `CRON_SECRET` | Tajna za `/api/cron/*` rute, 16+ znakova |
| `ADMIN_ALERT_TELEGRAM_BOT_TOKEN`, `ADMIN_ALERT_TELEGRAM_CHAT_ID` | Admin upozorenja na Telegram |
| `ADMIN_ALERT_EMAIL_TO`, `ADMIN_ALERT_EMAIL_FROM` | Admin upozorenja e-poštom (do 5 primalaca) |
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` | Google Business Profile za recenzije |
| `GOOGLE_TOKEN_KEY` | 32 bajta u base64; šifruje Google refresh token |
| `REVIEW_ALERT_EMAIL_FROM` | Pošiljalac upozorenja o lošoj recenziji |
| `MARKETING_EMAIL_FROM` | Pošiljalac marketinških kampanja |
| `MARKETING_UNSUBSCRIBE_SECRET` | Potpis linkova za odjavu, 32+ znaka |

---

## Skripte

| Komanda | Namena |
| --- | --- |
| `pnpm dev` | Razvojni server (Turbopack) |
| `pnpm build` / `pnpm start` | Produkcijski build i pokretanje, sa servisnim radnikom |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm test` | Testovi iz `tests/**/*.test.mjs` |
| `pnpm lint:secrets` | Provera tajni u svim fajlovima |
| `pnpm db:types` | Generiše `lib/supabase/database.types.ts` iz lokalne baze |
| `pnpm fonts:og` | Preuzima Inter fontove za Open Graph slike |
| `pnpm check:pwa-icons` | Proverava da su verzije PWA ikona usklađene |
| `pnpm pkg:frozen` / `pnpm pkg:install` | Instalacija zavisnosti |
| `pnpm pkg:audit` | Bezbednosni nalazi od nivoa `high` |

---

## Testovi i CI

- Testovi su u `tests/` i pokreću se ugrađenim `node --test`: admin filteri i statistika, oporavak naloga, ograničenje veličine zahteva, HTML kampanja, dnevni pregled, Google recenzije, HACCP granice, odstupanje zaliha i token za odjavu.
- Provera RLS-a i izolacije podataka između lokala ugrađena je u migracije (npr. `supabase/migrations/20261204120000_enable_rls_verification.sql`).
- [GitHub Actions](.github/workflows/ci.yml) pokreće **Quality checks** na svaki pull request i push na `main` (lint, typecheck, build), kao i nedeljno ponedeljkom.

Da provera bude obavezna: **Settings → Branches →** pravilo za `main` → **Require status checks to pass before merging** → izaberite **Quality checks**.

---

## Deploy u produkciju

1. **Supabase:** napravite produkcijski projekat, povežite ga i primenite migracije.

   ```bash
   supabase login
   supabase link --project-ref <project-ref>
   supabase db push
   ```

   U **Auth → URL Configuration** podesite produkcijsku adresu i povratne URL-ove
   `/auth/callback?next=/login` i `/auth/callback?next=/reset-password`. Za mailove za
   potvrdu i reset lozinke podesite sopstveni SMTP (npr. Resend), jer ugrađeni Supabase
   mail ima strogo ograničenje slanja.

2. **Edge Functions:** postavite tajne (`supabase secrets set …`) i deploy-ujte funkcije.
   Uputstvo je u [supabase/functions/README.md](supabase/functions/README.md).

3. **Hosting (npr. Vercel):** Node 22, `pnpm install --frozen-lockfile`, `pnpm build`.
   Postavite sve promenljive iz prethodnog odeljka sa produkcijskim vrednostima.
   Na sopstvenom serveru koristite `pnpm start` i podesite `TRUSTED_IP_HEADER`.

4. **Paddle:** pređite na `live` okruženje, napravite live cene i klijentski token,
   registrujte HTTPS webhook `https://<domen>/api/webhooks/paddle` i u Checkout
   podešavanjima postavite `https://<domen>/checkout` kao podrazumevani link za plaćanje.

5. **Cron:** podesite scheduler koji šalje `Authorization: Bearer $CRON_SECRET` na:
   - `/api/cron/admin-alerts` — na svakih 5–15 minuta
   - `/api/cron/google-reviews` — periodično preuzimanje recenzija

   Na Vercelu to može biti `vercel.json` sa `crons`; drugde bilo koji spoljni scheduler.

6. **Google OAuth:** dodajte redirect URI `https://<domen>/api/google-reviews/callback`
   (recenzije) i podesite Google provajder u Supabase Auth (prijava).

---

## Lista pre objave

### Blokira objavu

- [ ] Pravni pregled uslova korišćenja, privatnosti, povraćaja i FAQ-a kod advokata
- [ ] Popuniti sva mesta `[popuniti]` / `[potvrditi …]` u [`lib/legal/documents.ts`](lib/legal/documents.ts) i [`content/faq.ts`](content/faq.ts)
- [ ] Promeniti status dokumenata iz `nacrt` u `odobreno` u [`lib/legal/versions.ts`](lib/legal/versions.ts)
- [ ] Postaviti `TREUPLATE_COMPANY_*` i `TREUPLATE_CONTACT_EMAIL`
- [ ] Produkcijski Supabase projekat, `supabase db push`, Auth URL-ovi i SMTP
- [ ] Hosting i domen sa HTTPS-om
- [ ] Paddle live nalog (odobrenje), live cene, token i webhook
- [ ] Turnstile ključevi (bez njih produkcijska prijava ne radi)
- [ ] `RATE_LIMIT_HMAC_KEY`, `CRON_SECRET` i ostale tajne u produkciji

### Preporučeno

- [ ] Resend ključ i verifikovan domen (slanje narudžbenica dobavljaču trenutno vraća 501 bez provajdera)
- [ ] Scheduler za `/api/cron/*` rute
- [ ] Sentry DSN
- [ ] Ručni test celog toka: registracija → probni period → plaćanje → otkazivanje → brisanje naloga
- [ ] Pilot podaci za landing (broj restorana, utisci, logotipi) u [`content/landing-social-proof.ts`](content/landing-social-proof.ts)
- [ ] Obavezna CI provera na `main` grani

### Sitnice

- [ ] Ukloniti `app/privacy` i `app/terms` (preusmeravaju se, a sadrže `[UNESI]`)
- [ ] Dodati `TREUPLATE_COMPANY_*`, `SMTP_URL` i `TREUPLATE_DEPLOYMENT` u `.env.example`
- [ ] Ukloniti zastarele `PADDLE_PRICE_STARTER_*` iz lokalnog `.env.local`

---

## Ostalo

### Brend i PWA ikone

Znak se uređuje u [`components/brand/mark.mjs`](components/brand/mark.mjs). Zatim:

```bash
node scripts/generate-pwa-icons.mjs v3
```

Skripta ažurira `lib/config/pwa-icons.json` i `public/manifest.json`, generiše SVG i PNG
ikone i briše stare iz `public/icons/`. CI proverava usklađenost (`pnpm check:pwa-icons`).

### Provera PWA izolacije

Posle `pnpm build` i `pnpm start`: prijavite se, otvorite recepte, sastojke i šablon
smene, odjavite se i prijavite kao drugi korisnik. U DevTools proverite da lokalno
skladište i offline prikaz sadrže samo podatke novog korisnika.

### Vlasnik i licenca

- **Vlasnik:** _biće dodat_
- **Licenca:** nije dodeljena. Projekat je privatan; korišćenje i distribucija van ovog repozitorijuma traže saglasnost vlasnika.
