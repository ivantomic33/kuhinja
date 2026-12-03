-- =============================================================================
-- Detekcija anomalija: potrošnja vs normativ između dva popisa.
--
-- Sistemsko stanje = početno + dopuna − prodaja (normativ) − otpis, pa je
-- korekcija na popisu (izbrojano − sistem) upravo neobjašnjeno odstupanje.
-- Za svaki popis (osim prvog, koji je početna tačka) vraća:
--   expected = Σ prodaja (po normativu) od prethodnog popisa do ovog
--   gap      = −korekcija (pozitivno = manjak, negativno = višak)
-- Popis bez razlike ne upisuje red, ali ni ne menja zbir — intervali se spajaju.
-- security invoker: RLS na stock_moves / ingredients ostaje na snazi.
-- =============================================================================

create or replace function public.consumption_variance(
  p_venue_id uuid,
  p_last integer default 3
)
returns table (
  ingredient_id uuid,
  ingredient_name text,
  unit text,
  counted_at timestamptz,
  expected numeric,
  gap numeric,
  unit_cost numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with counts as (
    select
      m.ingredient_id,
      m.created_at,
      -m.qty_delta as gap,
      m.unit_cost,
      lag(m.created_at) over w as prev_at,
      row_number() over (partition by m.ingredient_id order by m.created_at desc) as rn
    from public.stock_moves m
    where m.venue_id = p_venue_id
      and m.type = 'korekcija'
      and not m.undone
    window w as (partition by m.ingredient_id order by m.created_at)
  )
  select
    c.ingredient_id,
    i.name,
    i.unit::text,
    c.created_at,
    coalesce(s.expected, 0),
    c.gap,
    coalesce(c.unit_cost, i.price, 0)
  from counts c
  join public.ingredients i on i.id = c.ingredient_id
  left join lateral (
    select sum(-p.qty_delta) as expected
    from public.stock_moves p
    where p.venue_id = p_venue_id
      and p.ingredient_id = c.ingredient_id
      and p.type = 'prodaja'
      and not p.undone
      and p.created_at > c.prev_at
      and p.created_at <= c.created_at
  ) s on true
  where c.prev_at is not null
    and c.rn <= least(greatest(coalesce(p_last, 3), 1), 10)
  order by c.ingredient_id, c.created_at desc;
$$;

revoke all on function public.consumption_variance(uuid, integer) from public, anon, authenticated;
grant execute on function public.consumption_variance(uuid, integer) to authenticated;
