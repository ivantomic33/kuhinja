-- Idempotent data migration: pilot_access -> manual_entitlements (binding, round 2).
--
-- Editor-safe: the whole migration is ONE statement (a DO block that executes
-- the body), so it applies completely or not at all even when the Supabase
-- SQL editor runs statements separately. The body is also re-runnable.
-- No temp tables. Not part of supabase/migrations.sql.
do $apply_migration$
begin
  execute $migration_sql$
-- =====================================================================
-- Binding (Ivan, round 2): copy pilot_access into manual_entitlements.
-- Idempotent: rows already copied are matched by (user_id, plan, starts_at,
-- ends_at, source = 'pilot_access'); a second run inserts 0 rows and writes
-- no audit row. A pilot that would overlap an existing manual grant is
-- skipped and listed in the audit metadata. pilot_access itself is left in
-- place (deprecated; dropped in a follow-up).
-- =====================================================================
do $copy$
declare
  v_copied integer := 0;
  v_skipped uuid[] := '{}';
  r record;
begin
  if to_regclass('public.pilot_access') is null then
    return;
  end if;

  for r in
    select pa.user_id,
      case
        when pa.plan = 'advanced' then 'business'
        when pa.plan in ('starter', 'pro', 'team', 'business') then pa.plan
        else 'pro'
      end as plan,
      pa.starts_at,
      pa.ends_at,
      coalesce(nullif(btrim(pa.note), ''), 'Migracija iz pilot_access') as reason
    from public.pilot_access pa
    where exists (select 1 from auth.users u where u.id = pa.user_id)
    order by pa.starts_at, pa.user_id
  loop
    if exists (
      select 1 from public.manual_entitlements m
      where m.source = 'pilot_access'
        and m.user_id = r.user_id
        and m.plan = r.plan
        and m.starts_at = r.starts_at
        and m.ends_at is not distinct from r.ends_at
    ) then
      continue;
    end if;
    if r.ends_at is not null and r.ends_at <= r.starts_at then
      v_skipped := v_skipped || r.user_id;
      continue;
    end if;
    if exists (
      select 1 from public.manual_entitlements m
      where m.user_id = r.user_id
        and m.revoked_at is null
        and tstzrange(m.starts_at, coalesce(m.ends_at, 'infinity'::timestamptz))
            && tstzrange(r.starts_at, coalesce(r.ends_at, 'infinity'::timestamptz))
    ) then
      v_skipped := v_skipped || r.user_id;
      continue;
    end if;
    insert into public.manual_entitlements (user_id, plan, starts_at, ends_at, reason, granted_by, source)
    values (r.user_id, r.plan, r.starts_at, r.ends_at, r.reason, null, 'pilot_access');
    v_copied := v_copied + 1;
  end loop;

  -- One system row per effective run: re-runs that copy nothing and only
  -- re-detect the same skipped pilots do not log again.
  if v_copied > 0 or (cardinality(v_skipped) > 0 and not exists (
    select 1 from public.admin_audit_log l where l.action = 'migrate_pilot_access'
  )) then
    perform public.admin_audit_system(
      'migrate_pilot_access',
      'Migracija pilot_access u manual_entitlements',
      'Migracija pilot_access u manual_entitlements',
      jsonb_build_object('copied', v_copied, 'skipped', cardinality(v_skipped), 'skipped_user_ids', to_jsonb(v_skipped))
    );
  end if;
end
$copy$;

comment on table public.pilot_access is
  'DEPRECATED: copied into public.manual_entitlements (20261227120200). Not read by billing_entitlement_row; drop in a follow-up.';

$migration_sql$;
end
$apply_migration$;
