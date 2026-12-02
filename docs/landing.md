# Početna strana TreuPlate-a

Javna ruta `/` je u `app/(marketing)/page.tsx`. Prikazuje hero sa WebP primerom obračuna, pitanja za vlasnike restorana, funkcije, iskustva korisnika kada su popunjena, pakete sa demo obrascem, FAQ i završni poziv na registraciju. Zajedničko podnožje prikazuje pravne linkove i podatke o pružaocu usluge.

## Podaci za objavu

- Podesi javne podatke firme u Vercelu ili u `.env.local` pomoću `TREUPLATE_COMPANY_NAME`, `TREUPLATE_COMPANY_PIB`, `TREUPLATE_COMPANY_REGISTRATION_NUMBER`, `TREUPLATE_COMPANY_ADDRESS`, `TREUPLATE_COMPANY_PHONE` i `TREUPLATE_CONTACT_EMAIL`. Podnožje prikazuje samo popunjena polja. Kontakt imejl koristi i obrazac za demo.
- U `content/landing-social-proof.ts` unesi stvarni broj restorana u pilot fazi, odobrene citate sa datumom odobrenja i dostupne logotipe partnera. Dok su sve tri stavke prazne, sekcija je skrivena.
- Zameni `placeholder-dashboard.webp`, `placeholder-magacin.webp` i `placeholder-trebovanje.webp` u `public/landing/`. U `components/marketing/LandingModules.tsx` ukloni oznake placeholdera i prilagodi `alt` tekst i dimenzije stvarnim snimcima. Učitavanje je odloženo.
- Potvrdi da li cenovnik prikazuje iznose sa PDV-om u podešavanjima naplate. Tekst uz pakete i u FAQ-u trenutno upućuje na konačni iznos pri naplati.

Za deljenje se koriste `/opengraph-image` i `/twitter-image`, dimenzija 1200 × 630. SEO koristi `NEXT_PUBLIC_SITE_URL` kada je podešen, zatim Vercelovu produkcionu adresu.

## Lokalna provera

Pokreni `npm run dev`. Otvori `/` na 375&nbsp;px, 768&nbsp;px i 1280&nbsp;px, proveri mobilni meni, sidro `#paketi`, demo obrazac i FAQ tastaturom. Prijava za pilot vodi na `/register?pilot=1`, a poređenje paketa na `/premium#poredjenje`.

`data-landing-cta` označava lokacije `hero`, `footer` i `mobile_sticky`.
