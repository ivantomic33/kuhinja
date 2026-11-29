# Normativi za knjigovođu (Faza 12)

Pro+ feature `accounting_norms`. Route: `/normativi`.

## Računica

- Neto po porciji = količina u receptu ÷ broj porcija
- Bruto = neto ÷ (1 − škart/100)
- Utrošak = bruto × prodato (kad je prekidač uključen)
- Decimale: 3 za kg/l (g→kg, ml→l), 0 za kom/pak

## Podaci

- Recepti + `recipe_items` / sastojci
- Prodaja: `recipe_sales` (bez `undone`), opciono RPC `normativ_sales(p_venue_id, p_from, p_to)`

## Izvoz

- `GET /api/normativi/export` — `format=pdf|xlsx`, `from`, `to`, `venueId`, `recipeIds` (≤200), `includeSales`
- Fajl: `normativi-{od}-{do}.pdf|xlsx`
- PDF: jedan blok po jelu (Noto Sans)
- Excel: kolona „Jelo“ po redu sastojka (Q19)

## UI

- Period: Ovaj mesec / Prošli mesec (default) / Kvartal (prethodni puni)
- Lista jela + pregled dokumenta + summary kartice
- Starter/Free: lock ekran
