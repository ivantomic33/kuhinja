-- Keep the existing ledger, including its RLS, history and frozen costs.
alter table public.waste_entries rename to waste_log;

-- The previous relation name remains available to existing queries and RPCs.
create view public.waste_entries with (security_invoker = true) as
select * from public.waste_log;

revoke all on public.waste_entries from public, anon, authenticated;
grant select, insert on public.waste_entries to authenticated;

-- The correction locks the original row without granting UPDATE on the ledger.
create or replace function public.add_waste_correction(
  p_entry_id uuid,
  p_note text default null
)
returns public.waste_log
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_orig public.waste_log;
  v_row public.waste_log;
begin
  if auth.uid() is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_entry_id is null then
    raise exception 'ENTRY_REQUIRED' using errcode = '22023';
  end if;

  if p_note is not null and char_length(p_note) > 500 then
    raise exception 'INVALID_NOTE' using errcode = '22023';
  end if;

  select * into v_orig
  from public.waste_log
  where id = p_entry_id and public.is_member(workspace_id, 'cook')
  for update;

  if not found then
    raise exception 'ENTRY_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_orig.is_correction then
    raise exception 'CANNOT_CORRECT_CORRECTION' using errcode = 'P0001';
  end if;

  if not public.is_member(v_orig.workspace_id, 'cook') then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if not public.workspace_has_feature(v_orig.workspace_id, 'waste_log') then
    raise exception 'UPGRADE_REQUIRED' using errcode = 'P0001';
  end if;

  if v_orig.created_at < (now() - interval '24 hours') then
    raise exception 'CORRECTION_WINDOW_EXPIRED' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.waste_log w
    where w.corrects_entry_id = p_entry_id and w.is_correction
  ) then
    raise exception 'CORRECTION_ALREADY_EXISTS' using errcode = 'P0001';
  end if;

  insert into public.waste_log (
    workspace_id,
    ingredient_id,
    recipe_id,
    ingredient_name_snapshot,
    quantity,
    unit,
    reason,
    unit_cost_snapshot,
    is_correction,
    corrects_entry_id,
    note,
    created_by
  ) values (
    v_orig.workspace_id,
    v_orig.ingredient_id,
    v_orig.recipe_id,
    v_orig.ingredient_name_snapshot,
    -v_orig.quantity,
    v_orig.unit,
    'greška',
    v_orig.unit_cost_snapshot,
    true,
    v_orig.id,
    nullif(trim(coalesce(p_note, '')), ''),
    auth.uid()
  )
  returning * into v_row;

  return v_row;
end;
$$;
