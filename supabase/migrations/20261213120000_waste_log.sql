-- The append-only ledger remains the source of truth for waste and corrections.
create view public.waste_log with (security_invoker = true) as
select id, workspace_id, ingredient_id, quantity, reason, created_at, unit, cost_rsd, is_correction
from public.waste_entries
where ingredient_id is not null;

revoke all on public.waste_log from public, anon, authenticated;
grant select on public.waste_log to authenticated;
