-- Redesign PR 3: stock_levels.storage_location (frizider | magacin | zamrzivac).
--
-- Editor-safe: the whole migration is ONE statement (a DO block that executes
-- the body), so it applies completely or not at all even when the Supabase
-- SQL editor runs statements separately. The body is also re-runnable.
-- No temp tables. Not part of supabase/migrations.sql.
do $apply_migration$
begin
  execute $migration_sql$
-- =====================================================================
-- Redesign PR 3 — storage location per stock item (decision 5, §6.1).
-- Location lives on stock_levels (venue × ingredient). No new policy: the
-- column inherits stock_levels RLS (select cook+, insert/update chef+).
-- =====================================================================
alter table public.stock_levels
  add column if not exists storage_location text;

alter table public.stock_levels
  drop constraint if exists stock_levels_storage_location_check;

alter table public.stock_levels
  add constraint stock_levels_storage_location_check
  check (storage_location is null or storage_location in ('frizider', 'magacin', 'zamrzivac'));

comment on column public.stock_levels.storage_location is
  'Mesto u skladištu: frizider | magacin | zamrzivac. NULL = nije dodeljeno.';

create index if not exists stock_levels_venue_location_idx
  on public.stock_levels (venue_id, storage_location);

$migration_sql$;
end
$apply_migration$;
