-- Recipe cost change alerts (port of feature/3-notifications onto the alerts table).
--
--  * New alert kind 'recipe_cost_change'.
--  * When recipe_cost_snapshot.portion_cost moves by more than 5 % (for example
--    after an ingredient price change or a restock), one alert is written for
--    the recipe's workspace. While that alert is unread, later changes update
--    it in place and keep the original old cost, so the chef sees the whole
--    move since the last time they looked.
--  * Reading stays chef+ (alerts_select_chef) and paid (alerts_require_paid_access).
--
-- Editor-safe: the whole body is ONE statement (a DO block that executes it),
-- so it applies completely or not at all. Re-runnable.
-- Not part of supabase/migrations.sql.
do $apply_migration$
begin
  execute $migration_sql$

alter table public.alerts drop constraint if exists alerts_kind_check;
alter table public.alerts
  add constraint alerts_kind_check
  check (kind in ('food_cost_over_target', 'low_stock', 'recipe_cost_change'));

create or replace function public.notify_recipe_cost_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_change numeric;
begin
  if old.portion_cost is null or old.portion_cost <= 0 or new.portion_cost is null then
    return new;
  end if;

  v_change := abs(new.portion_cost - old.portion_cost) / old.portion_cost * 100;
  if v_change <= 5 then
    return new;
  end if;

  select r.name into v_name from public.recipes r where r.id = new.recipe_id;

  insert into public.alerts as a (workspace_id, kind, subject_id, payload)
  values (
    new.workspace_id,
    'recipe_cost_change',
    new.recipe_id,
    jsonb_build_object(
      'recipe_name', coalesce(v_name, ''),
      'old_cost', round(old.portion_cost, 6),
      'new_cost', round(new.portion_cost, 6),
      'change_percent', round((new.portion_cost - old.portion_cost) / old.portion_cost * 100, 2)
    )
  )
  on conflict (kind, subject_id) where read_at is null do update
  set
    payload = jsonb_build_object(
      'recipe_name', coalesce(v_name, ''),
      'old_cost', a.payload -> 'old_cost',
      'new_cost', round(new.portion_cost, 6),
      'change_percent', case
        when coalesce((a.payload ->> 'old_cost')::numeric, 0) > 0 then round(
          (new.portion_cost - (a.payload ->> 'old_cost')::numeric)
            / (a.payload ->> 'old_cost')::numeric * 100,
          2
        )
        else null
      end
    ),
    created_at = now();

  return new;
end;
$$;

revoke all on function public.notify_recipe_cost_change() from public, anon, authenticated;

drop trigger if exists recipe_cost_snapshot_notify_change on public.recipe_cost_snapshot;
create trigger recipe_cost_snapshot_notify_change
  after update of portion_cost on public.recipe_cost_snapshot
  for each row
  when (old.portion_cost is distinct from new.portion_cost)
  execute function public.notify_recipe_cost_change();

  $migration_sql$;
end
$apply_migration$;
