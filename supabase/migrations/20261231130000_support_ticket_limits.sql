-- Per-user limits for support tickets and replies (security audit #21).
-- The RPCs are granted to `authenticated`, so the limit lives here and not only
-- in the Next.js server action: a script with a user's JWT cannot bypass it.
--   * new tickets: 5 per hour and 20 per 24 h per user
--   * user replies: 30 per 10 minutes per user (across all of their tickets)
-- Staff replies (p_as_support) are not limited.
-- An advisory lock per user serialises concurrent calls so parallel requests
-- cannot all pass the count check. Re-runnable (create or replace / if not exists).

create index if not exists support_tickets_user_created_idx
  on public.support_tickets (user_id, created_at desc);

create or replace function public.support_ticket_create(p_subject text, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_id uuid;
  v_at timestamptz := clock_timestamp();
  v_subject text := regexp_replace(p_subject, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  v_body text := regexp_replace(p_body, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  v_last_hour integer;
  v_last_day integer;
begin
  if not public.support_ticket_user_active() then
    raise exception 'SUPPORT_ACCESS_DENIED' using errcode = '42501';
  end if;
  if v_subject is null or char_length(v_subject) not between 1 and 120
     or v_body is null or char_length(v_body) not between 1 and 4000 then
    raise exception 'SUPPORT_INVALID_INPUT' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('support_ticket:' || auth.uid()::text, 0));
  select count(*) filter (where t.created_at > v_at - interval '1 hour'),
         count(*)
    into v_last_hour, v_last_day
    from public.support_tickets t
   where t.user_id = auth.uid()
     and t.created_at > v_at - interval '24 hours';
  if v_last_hour >= 5 or v_last_day >= 20 then
    raise exception 'SUPPORT_RATE_LIMITED' using errcode = 'P0001';
  end if;

  insert into public.support_tickets (user_id, subject, created_at, updated_at)
  values (auth.uid(), v_subject, v_at, v_at) returning id into v_id;
  insert into public.support_ticket_messages (ticket_id, sender, body, created_at)
  values (v_id, 'user', v_body, v_at);
  return v_id;
end
$fn$;

create or replace function public.support_ticket_reply(p_ticket_id uuid, p_body text, p_as_support boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_at timestamptz;
  v_body text := regexp_replace(p_body, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  v_recent integer;
begin
  if p_as_support then
    perform public.admin_require('support');
  elsif not public.support_ticket_user_active() then
    raise exception 'SUPPORT_ACCESS_DENIED' using errcode = '42501';
  end if;
  if p_as_support is null or v_body is null or char_length(v_body) not between 1 and 4000 then
    raise exception 'SUPPORT_INVALID_INPUT' using errcode = '22023';
  end if;

  perform 1 from public.support_tickets t
  where t.id = p_ticket_id and (p_as_support or t.user_id = auth.uid())
  for update;
  if not found then
    raise exception 'SUPPORT_ACCESS_DENIED' using errcode = '42501';
  end if;

  if not p_as_support then
    perform pg_advisory_xact_lock(hashtextextended('support_reply:' || auth.uid()::text, 0));
    select count(*) into v_recent
      from public.support_ticket_messages m
      join public.support_tickets t on t.id = m.ticket_id
     where t.user_id = auth.uid()
       and m.sender = 'user'
       and m.created_at > clock_timestamp() - interval '10 minutes';
    if v_recent >= 30 then
      raise exception 'SUPPORT_RATE_LIMITED' using errcode = 'P0001';
    end if;
  end if;

  v_at := clock_timestamp();
  insert into public.support_ticket_messages (ticket_id, sender, body, created_at)
  values (p_ticket_id, case when p_as_support then 'support' else 'user' end, v_body, v_at);
  update public.support_tickets t set updated_at = v_at where t.id = p_ticket_id;

  if p_as_support then
    perform public.admin_audit_write(
      'support.reply', 'Odgovor na tiket', 'Korisnička podrška', 'support_ticket', p_ticket_id::text
    );
  end if;
end
$fn$;

-- create or replace keeps existing grants; restate them so a fresh apply matches.
revoke all on function public.support_ticket_create(text, text),
  public.support_ticket_reply(uuid, text, boolean) from public, anon, service_role;
grant execute on function public.support_ticket_create(text, text),
  public.support_ticket_reply(uuid, text, boolean) to authenticated;
