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

-- Corrections originate in the checked RPC and keep the original unit cost.
alter policy waste_entries_insert_member on public.waste_log with check (
  not is_correction and public.is_member(workspace_id, 'cook')
  and public.workspace_has_feature(workspace_id, 'waste_log')
  and created_by = auth.uid()
);

create or replace function public.waste_entries_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_price numeric;
  v_unit text;
  v_portion numeric;
  v_db_cost numeric;
begin
  if new.created_by is null then
    new.created_by := auth.uid();
  end if;

  if new.created_at is null then
    new.created_at := now();
  end if;

  if new.is_correction then return new; end if;

  if new.ingredient_id is not null then
    select i.name, i.price, i.unit
      into v_name, v_price, v_unit
    from public.ingredients i
    where i.id = new.ingredient_id
      and i.workspace_id = new.workspace_id;

    if v_name is null then
      raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0002';
    end if;

    if new.ingredient_name_snapshot is null or length(trim(new.ingredient_name_snapshot)) = 0 then
      new.ingredient_name_snapshot := v_name;
    end if;

    if new.unit is null or length(trim(new.unit)) = 0 then
      new.unit := v_unit;
    end if;

    v_db_cost := coalesce(v_price, 0);

    if new.unit_cost_snapshot is null then
      new.unit_cost_snapshot := v_db_cost;
    elsif new.client_id is null
      and round(new.unit_cost_snapshot::numeric, 4) is distinct from round(v_db_cost::numeric, 4) then
      -- Online path: client must not invent a different unit cost.
      raise exception 'UNIT_COST_MISMATCH' using errcode = 'P0001';
    end if;
    -- Offline path (client_id set): keep cached snapshot from capture time.

  elsif new.recipe_id is not null then
    select r.name into v_name
    from public.recipes r
    where r.id = new.recipe_id
      and r.workspace_id = new.workspace_id;

    if v_name is null then
      raise exception 'RECIPE_NOT_FOUND' using errcode = 'P0002';
    end if;

    if new.ingredient_name_snapshot is null or length(trim(new.ingredient_name_snapshot)) = 0 then
      new.ingredient_name_snapshot := v_name;
    end if;

    if new.unit is null or length(trim(new.unit)) = 0 then
      new.unit := 'kom';
    end if;

    select s.portion_cost into v_portion
    from public.recipe_cost_snapshot s
    where s.recipe_id = new.recipe_id;

    if v_portion is null then
      -- Attempt refresh once (F3 helper).
      perform public.refresh_recipe_cost_snapshot(new.recipe_id);
      select s.portion_cost into v_portion
      from public.recipe_cost_snapshot s
      where s.recipe_id = new.recipe_id;
    end if;

    if v_portion is null then
      raise exception 'RECIPE_COST_UNAVAILABLE' using errcode = 'P0001';
    end if;

    v_db_cost := v_portion;

    if new.unit_cost_snapshot is null then
      new.unit_cost_snapshot := v_db_cost;
    elsif new.client_id is null
      and round(new.unit_cost_snapshot::numeric, 4) is distinct from round(v_db_cost::numeric, 4) then
      raise exception 'UNIT_COST_MISMATCH' using errcode = 'P0001';
    end if;
  else
    raise exception 'SUBJECT_REQUIRED' using errcode = '22023';
  end if;

  if new.unit_cost_snapshot is null or new.unit_cost_snapshot < 0 then
    raise exception 'INVALID_UNIT_COST' using errcode = '22023';
  end if;

  return new;
end;
$$;
