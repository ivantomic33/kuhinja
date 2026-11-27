-- Keep the existing ledger, including its RLS, history and frozen costs.
alter table public.waste_entries rename to waste_log;

-- The previous relation name remains available to existing queries and RPCs.
create view public.waste_entries with (security_invoker = true) as
select * from public.waste_log;

revoke all on public.waste_entries from public, anon, authenticated;
grant select, insert on public.waste_entries to authenticated;
