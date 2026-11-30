# Početna strana TreuPlate-a

Javna ruta `/` je u `app/(marketing)/page.tsx`. Prikazuje hero sa WebP primerom obračuna, pitanja za vlasnike restorana, funkcije, iskustva korisnika kada su popunjena, pakete sa demo obrascem, FAQ i završni poziv na registraciju. Zajedničko podnožje prikazuje pravne linkove i podatke o pružaocu usluge.

## Podaci za objavu

- Popuni naziv firme, PIB, matični broj, adresu i telefon u `content/service-provider.ts`. Podesi `TREUPLATE_CONTACT_EMAIL` u Vercelu i u `.env.local` za lokalnu proveru. Ista adresa se prikazuje u podnožju i koristi za demo zahtev. Obrazac sastavlja e-poruku koju posetilac šalje iz svoje aplikacije za e-poštu.
- U `content/landing-social-proof.ts` unesi stvarni broj restorana u pilot fazi, odobrene citate sa datumom odobrenja i dostupne logotipe partnera. Dok su sve tri stavke prazne, sekcija je skrivena.
- Zameni `placeholder-dashboard.webp`, `placeholder-magacin.webp` i `placeholder-trebovanje.webp` u `public/landing/`. U `components/marketing/LandingModules.tsx` ukloni oznake placeholdera i prilagodi `alt` tekst i dimenzije stvarnim snimcima. Učitavanje je odloženo.
- Potvrdi da li cenovnik prikazuje iznose sa PDV-om u podešavanjima naplate. Tekst uz pakete i u FAQ-u trenutno upućuje na konačni iznos pri naplati.

Za deljenje se koriste `/opengraph-image` i `/twitter-image`, dimenzija 1200 × 630. SEO koristi `NEXT_PUBLIC_SITE_URL` kada je podešen, zatim Vercelovu produkcionu adresu.

## Lokalna provera

Pokreni `npm run dev`. Otvori `/` na 375&nbsp;px, 768&nbsp;px i 1280&nbsp;px, proveri mobilni meni, sidro `#paketi`, demo obrazac i FAQ tastaturom. Prijava za pilot vodi na `/register?pilot=1`, a poređenje paketa na `/premium#poredjenje`.

`data-landing-cta` označava lokacije `hero`, `footer` i `mobile_sticky`.
