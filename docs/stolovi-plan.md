# Modul Stolovi — plan

Dva dijela: editor za vlasnika i javna stranica `imesite.com/stolovi`.

> **Dostupno samo na Pro paketu (i višim: Business).** Free korisnici vide modul u meniju s bravom i ponudom za nadogradnju, ali ne mogu otvoriti editor, objaviti stranicu niti primati rezervacije.

## Pro paket — pravila pristupa

Gate ide kroz postojeći sistem paketa, isto kao HACCP, normativi i uvoz iz kase:

1. **Entitlement flag** — u `lib/plan/entitlements.ts` dodati `tableReservations: boolean` u `PlanEntitlements` i `tableReservations: proPlus` u `getEntitlements()`. `minPlanFor("tableReservations")` onda sam vraća `"pro"` za bravu u meniju.
2. **Baza (izvor istine)** — nova migracija koja proširuje `public.workspace_has_feature` s `when 'tableReservations' then v_pro_plus`. Frontend provjera nije dovoljna.
3. **Meni** — stavka u `components/layout/nav-routes.ts` s `lockFlag: "tableReservations"`.
4. **Stranica editora** — server komponenta poziva `workspace_has_feature(..., 'tableReservations')`; ako je `false`, prikazuje ponudu za nadogradnju umjesto editora (isti obrazac kao `app/(app)/uvoz/page.tsx`).
5. **Server akcije i API** — svako snimanje stolova, objava i potvrda/odbijanje rezervacije prvo provjerava feature i vraća grešku ako paket nije Pro.
6. **RLS / RPC za rezervacije** — upis nove rezervacije (javni gost) radi se kroz `security definer` RPC koji odbija ako vlasnik lokala više nema Pro.
7. **Poređenje paketa** — dodati red "Stolovi i rezervacije" u `lib/billing/compare.ts`.

**Kad vlasnik izgubi Pro (otkaz ili istek):**
- Raspored stolova i postojeće rezervacije ostaju u bazi, ništa se ne briše.
- Editor se zaključava, a javna stranica `imesite.com/stolovi` prikazuje "Rezervacije trenutno nisu dostupne" i ne prima nove rezervacije.
- Ponovnom nadogradnjom sve se vraća bez ponovnog podešavanja.

## Tok korištenja

1. Vlasnik otvori "Stolovi" i dobije prazan prostor lokala. Može podesiti dimenzije sale ili ubaciti zidove, vrata, šank i terasu.
2. Iz palete povlači stolove (okrugli, kvadratni, pravougaoni) i bira broj stolica: 2, 4, 6 ili 8. Stolice se automatski rasporede oko stola.
3. Stolove može pomjerati, rotirati, spajati (npr. dva stola od 4 postaju sto od 8) i imenovati ("T5", "Terasa 2").
4. Pritiskom na "Objavi" dobije javni link `imesite.com/stolovi`.
5. Gost na tom linku vidi lokal u 3D-u, bira slobodan sto, upisuje datum, vrijeme, broj ljudi i telefon. Opciono upiše šta želi jesti.
6. Vlasnik na svom pregledu odmah vidi novu rezervaciju i može je potvrditi ili odbiti.

## Statusi stolova (boje)

- Zeleno: slobodan.
- Žuto: čeka potvrdu.
- Crveno: rezervisan, s vremenom i brojem gostiju.
- Sivo: zauzet ili nedostupan.

Status zavisi od datuma i sata, ne samo od "da/ne". Zato se u bazi čuvaju rezervacije s terminom, a ne stalna oznaka na stolu.

## Tehnologija

- 3D: Three.js preko React Three Fiber (`@react-three/fiber` i `drei`). Za editor `DragControls` ili `TransformControls`.
- Editor u 2D pogledu odozgo, 3D za pregled i gost-stranicu. Može prekidač "2D / 3D".
- Modeli: počni s jednostavnim oblicima (box, cylinder), kasnije gotovi .glb modeli.
- Baza: Supabase (Postgres) s tabelama `restorani`, `stolovi`, `rezervacije`.
- Uživo ažuriranje: Supabase Realtime, pa se boje mijenjaju bez osvježavanja.
- Obavještenja: email preko Resend (`lib/floor/reservation-email.ts`) — vlasniku nova rezervacija, gostu potvrda i otkazivanje. Podsjetnik prije termina kasnije, isto emailom.

## Struktura podataka

- `stolovi`: id, restoran_id, naziv, oblik, broj_mjesta, x, y, rotacija, zona.
- `rezervacije`: id, sto_id, datum, od, do, broj_gostiju, ime, telefon, napomena, narudžba_unaprijed, status.

## Važna pravila

- Pristup samo na Pro paketu i višim (vidi gore), provjera u bazi.
- Spriječi duplu rezervaciju istog stola u preklapajućem terminu (provjera u bazi, ne samo u frontendu).
- Podesi trajanje rezervacije, npr. 90 do 120 minuta.
- Ako gost upiše 5 ljudi, prikaži samo stolove s najmanje 5 mjesta.
- Zaštita od lažnih rezervacija: potvrda telefona kodom ili zaštita od botova.
- Javna stranica ne smije prikazivati lična imena i telefone drugih gostiju, samo zauzetost.

## Redoslijed izrade

1. Pro gate (entitlement flag, `workspace_has_feature`, zaključan meni) i 2D editor: dodavanje, pomjeranje i brisanje stolova, broj stolica, snimanje u bazu.
2. Rezervacije s datumom i vremenom, plus pregled za vlasnika.
3. Javna stranica sa statusima uživo.
4. 3D prikaz.
5. Email podsjetnici, narudžba hrane unaprijed i widget za Instagram.
