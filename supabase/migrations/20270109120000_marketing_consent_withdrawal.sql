-- =============================================================================
-- Marketing consent withdrawal (GDPR / ZZPL: withdrawing must be as easy as giving).
-- legal_consents stays append-only for clients; the only change path is
-- set_marketing_consent(), which uses server time and touches only the caller's
-- own 'marketing' rows. Rows are kept (withdrawn_at set) as proof of past consent.
-- Active recipients: document = 'marketing', current version, withdrawn_at is null.
-- =============================================================================

alter table public.legal_consents
  add column if not exists withdrawn_at timestamptz;

create or replace function public.set_marketing_consent(p_version text, p_opt_in boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if p_opt_in then
    if char_length(trim(coalesce(p_version, ''))) = 0 then
      raise exception 'version required' using errcode = '22023';
    end if;
    insert into public.legal_consents (user_id, document, version)
    values (v_uid, 'marketing', p_version)
    on conflict (user_id, document, version)
      do update set accepted_at = now(), withdrawn_at = null;
  else
    update public.legal_consents
    set withdrawn_at = now()
    where user_id = v_uid
      and document = 'marketing'
      and withdrawn_at is null;
  end if;
end;
$$;

revoke all on function public.set_marketing_consent(text, boolean) from public, anon;
grant execute on function public.set_marketing_consent(text, boolean) to authenticated;

-- Admin audit row for a marketing campaign send (owner only, reason required).
create or replace function public.admin_log_campaign(
  p_subject text,
  p_recipients integer,
  p_test boolean,
  p_reason text,
  p_ip text default null,
  p_user_agent text default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  perform public.admin_require('owner');
  return public.admin_audit_write(
    case when p_test then 'marketing.campaign_test' else 'marketing.campaign_send' end,
    case when p_test then 'Test kampanje · ' else 'Poslao kampanju · ' end || left(coalesce(p_subject, ''), 200),
    p_reason, 'campaign', null, left(p_subject, 200), p_ip, p_user_agent,
    jsonb_build_object('recipients', greatest(coalesce(p_recipients, 0), 0)), not coalesce(p_test, false)
  );
end
$fn$;

revoke all on function public.admin_log_campaign(text, integer, boolean, text, text, text) from public, anon;
grant execute on function public.admin_log_campaign(text, integer, boolean, text, text, text) to authenticated;
