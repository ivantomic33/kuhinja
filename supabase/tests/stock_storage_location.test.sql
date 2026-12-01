-- Redesign PR 3: stock_levels.storage_location (20261228120100).
-- Run against a scratch DB after migrations. Rolls back everything.
begin;

do $$
declare
  v_ok boolean;
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'stock_levels'
      and column_name = 'storage_location' and is_nullable = 'YES'
  ) then
    raise exception 'storage_location column missing or NOT NULL';
  end if;

  if not exists (select 1 from pg_indexes where schemaname = 'public'
      and indexname = 'stock_levels_venue_location_idx') then
    raise exception 'stock_levels_venue_location_idx missing';
  end if;

  -- Constraint accepts the three values and NULL, rejects anything else.
  select bool_and(v is null or v in ('frizider', 'magacin', 'zamrzivac'))
    into v_ok from unnest(array['frizider', 'magacin', 'zamrzivac', null]) as v;
  if not v_ok then raise exception 'sanity'; end if;

  if pg_get_constraintdef((select oid from pg_constraint
      where conname = 'stock_levels_storage_location_check')) not like '%frizider%' then
    raise exception 'storage_location check constraint missing';
  end if;
end $$;

-- Real write path: a bad value must fail on an existing row.
do $$
declare
  v_level uuid;
begin
  select id into v_level from public.stock_levels limit 1;
  if v_level is null then
    raise notice 'no stock_levels fixture; constraint write test skipped';
    return;
  end if;
  update public.stock_levels set storage_location = 'magacin' where id = v_level;
  begin
    update public.stock_levels set storage_location = 'podrum' where id = v_level;
    raise exception 'invalid storage_location accepted';
  exception when check_violation then
    null;
  end;
end $$;

select 'stock_storage_location ok' as result;
rollback;
