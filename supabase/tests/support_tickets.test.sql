-- Run against the migrated local database. Fixtures are rolled back.
begin;
select '1..1';

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('a7000000-0000-4000-8000-000000000001', 'ticket.customer@example.test', 'authenticated', 'authenticated', '{"full_name":"Ticket Customer"}'),
  ('a7000000-0000-4000-8000-000000000002', 'ticket.other@example.test', 'authenticated', 'authenticated', '{}'),
  ('a7000000-0000-4000-8000-000000000003', 'ticket.staff@example.test', 'authenticated', 'authenticated', '{}'),
  ('a7000000-0000-4000-8000-000000000004', 'ticket.reader@example.test', 'authenticated', 'authenticated', '{}');

insert into public.app_admins (user_id, role) values
  ('a7000000-0000-4000-8000-000000000003', 'support'),
  ('a7000000-0000-4000-8000-000000000004', 'reader');

create function pg_temp.ticket_act_as(p_user uuid, p_aal text)
returns void language plpgsql as $test$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', p_user, 'role', 'authenticated', 'aal', p_aal
  )::text, true);
end
$test$;

create function pg_temp.expect_ticket_error(p_sql text, p_code text, p_error text)
returns void language plpgsql as $test$
begin
  execute p_sql;
  raise exception 'Expected SQLSTATE % for %', p_code, p_sql;
exception when others then
  if sqlstate <> p_code or position(p_error in sqlerrm) = 0 then
    raise exception 'Unexpected result for %: % (%)', p_sql, sqlerrm, sqlstate;
  end if;
end
$test$;

grant execute on function pg_temp.ticket_act_as(uuid, text) to authenticated;
grant execute on function pg_temp.expect_ticket_error(text, text, text) to authenticated, anon;

do $test$
declare
  customer constant uuid := 'a7000000-0000-4000-8000-000000000001';
  other_user constant uuid := 'a7000000-0000-4000-8000-000000000002';
  staff constant uuid := 'a7000000-0000-4000-8000-000000000003';
  reader constant uuid := 'a7000000-0000-4000-8000-000000000004';
  ticket uuid;
  first_reply uuid;
  second_reply uuid;
  activity_at timestamptz;
begin
  assert exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'support_tickets'
  ), 'ticket changes notify subscribers';
  assert not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'support_ticket_messages'
  ), 'message bodies are read through the thread, not published';

  set local role anon;
  perform pg_temp.expect_ticket_error('select * from public.support_tickets', '42501', 'permission denied');
  perform pg_temp.expect_ticket_error($sql$select public.support_ticket_create('Problem', 'Opis')$sql$, '42501', 'permission denied');
  reset role;

  set local role authenticated;
  perform pg_temp.ticket_act_as(customer, 'aal1');
  perform pg_temp.expect_ticket_error(
    $sql$select public.support_ticket_create('Problem', E'\n\t ')$sql$, '22023', 'SUPPORT_INVALID_INPUT'
  );
  perform pg_temp.expect_ticket_error(
    $sql$select public.support_ticket_create(repeat('a', 121), 'Opis')$sql$, '22023', 'SUPPORT_INVALID_INPUT'
  );
  ticket := public.support_ticket_create('  Problem  ', '  Opis problema  ');
  if (select status from public.support_tickets where id = ticket) <> 'waiting_support' then
    raise exception 'New ticket must wait for Support';
  end if;
  perform pg_temp.expect_ticket_error(
    format('select public.support_ticket_resolve(%L)', ticket), '42501', 'ADMIN_FORBIDDEN'
  );
  assert (select subject from public.support_tickets where id = ticket) = 'Problem';
  assert (select body from public.support_ticket_messages where ticket_id = ticket) = 'Opis problema';
  assert public.support_ticket_unread_count() = 0;
  perform pg_temp.expect_ticket_error(
    format($sql$select public.support_ticket_reply(%L, 'Lažni odgovor', true)$sql$, ticket), '42501', 'ADMIN_FORBIDDEN'
  );
  perform pg_temp.expect_ticket_error(
    format($sql$insert into public.support_ticket_messages(ticket_id, sender, body) values (%L, 'support', 'Lažni odgovor')$sql$, ticket),
    '42501', 'permission denied'
  );
  perform pg_temp.expect_ticket_error(
    'select * from public.support_ticket_admin_list(0)', '42501', 'ADMIN_FORBIDDEN'
  );
  perform pg_temp.expect_ticket_error(
    format($sql$select * from public.support_ticket_admin_get(%L)$sql$, ticket), '42501', 'ADMIN_FORBIDDEN'
  );

  perform pg_temp.ticket_act_as(other_user, 'aal2');
  assert (select count(*) from public.support_tickets where id = ticket) = 0;
  assert (select count(*) from public.support_ticket_messages where ticket_id = ticket) = 0;
  perform pg_temp.expect_ticket_error(
    format($sql$select public.support_ticket_reply(%L, 'Tudji tiket', false)$sql$, ticket), '42501', 'SUPPORT_ACCESS_DENIED'
  );

  perform pg_temp.ticket_act_as(reader, 'aal2');
  assert (select count(*) from public.support_tickets where id = ticket) = 0;
  perform pg_temp.expect_ticket_error(
    'select * from public.support_ticket_admin_list(0)', '42501', 'ADMIN_FORBIDDEN'
  );

  perform pg_temp.ticket_act_as(staff, 'aal1');
  assert (select count(*) from public.support_tickets where id = ticket) = 0;
  assert (select count(*) from public.support_ticket_messages where ticket_id = ticket) = 0;
  perform pg_temp.expect_ticket_error(
    format($sql$select public.support_ticket_reply(%L, '2FA potrebno', true)$sql$, ticket), '42501', 'ADMIN_MFA_REQUIRED'
  );

  perform pg_temp.ticket_act_as(staff, 'aal2');
  assert (
    select sender_email = 'ticket.customer@example.test' and sender_name = 'Ticket Customer'
    from public.support_ticket_admin_list(0) where id = ticket
  ), 'staff can identify the sender';
  assert (
    select problem_preview = 'Opis problema'
    from public.support_ticket_admin_get(ticket)
  ), 'staff can load the original problem directly';
  assert (select count(*) from public.support_ticket_messages where ticket_id = ticket) = 1;
  perform public.support_ticket_reply(ticket, 'Prvi odgovor', true);
  perform public.support_ticket_reply(ticket, 'Drugi odgovor', true);
  if (select status from public.support_tickets where id = ticket) <> 'waiting_user' then
    raise exception 'Staff reply must move ticket to waiting for user';
  end if;
  perform public.support_ticket_resolve(ticket);
  if (select status from public.support_tickets where id = ticket) <> 'resolved' then
    raise exception 'Staff must be able to resolve ticket';
  end if;
  select m.id into first_reply from public.support_ticket_messages m where m.ticket_id = ticket and m.body = 'Prvi odgovor';
  select m.id into second_reply from public.support_ticket_messages m where m.ticket_id = ticket and m.body = 'Drugi odgovor';
  select updated_at into activity_at from public.support_tickets where id = ticket;
  assert public.support_ticket_unread_count() = 0, 'staff count contains their own tickets only';
  assert not exists (select 1 from public.support_ticket_unread_ids(array[ticket]));
  assert (
    select count(*) from public.admin_audit_log
    where actor_id = staff and action = 'support.reply' and target_id = ticket::text
  ) = 2, 'staff attribution remains in the internal audit log';
  perform pg_temp.expect_ticket_error(
    format($sql$select public.support_ticket_mark_read(%L, array[%L]::uuid[])$sql$, ticket, first_reply),
    '42501', 'SUPPORT_ACCESS_DENIED'
  );

  perform pg_temp.ticket_act_as(customer, 'aal1');
  assert public.support_ticket_unread_count() = 2;
  assert (select count(*) from public.support_ticket_unread_ids(array[ticket])) = 1;
  assert (select sender from public.support_ticket_messages where id = first_reply) = 'support';
  assert not exists (
    select 1 from jsonb_object_keys((select to_jsonb(m) from public.support_ticket_messages m where m.id = first_reply)) k
    where k not in ('id', 'ticket_id', 'sender', 'body', 'created_at', 'read_at')
  ), 'public message data contains no staff identifier';
  perform public.support_ticket_mark_read(ticket, array[first_reply]);
  assert public.support_ticket_unread_count() = 1;
  assert (select read_at is null from public.support_ticket_messages where id = second_reply);
  assert (select updated_at from public.support_tickets where id = ticket) = activity_at, 'reading does not reorder the tickets';
  perform public.support_ticket_mark_read(ticket, array[first_reply]);
  assert public.support_ticket_unread_count() = 1, 'repeated read is idempotent';
  perform public.support_ticket_reply(ticket, 'Hvala', false);
  if (select status from public.support_tickets where id = ticket) <> 'waiting_support' then
    raise exception 'Customer reply must reopen the ticket';
  end if;
  assert (select sender from public.support_ticket_messages where ticket_id = ticket and body = 'Hvala') = 'user';
  perform public.support_ticket_mark_read(ticket, array[second_reply]);
  assert public.support_ticket_unread_count() = 0;
  assert not exists (select 1 from public.support_ticket_unread_ids(array[ticket]));
  reset role;

  insert into public.account_suspensions(user_id, reason) values (customer, 'Test');
  set local role authenticated;
  perform pg_temp.ticket_act_as(customer, 'aal1');
  assert (select count(*) from public.support_tickets where id = ticket) = 0;
  perform pg_temp.expect_ticket_error(
    $sql$select public.support_ticket_create('Problem', 'Opis')$sql$, '42501', 'SUPPORT_ACCESS_DENIED'
  );
  reset role;
end
$test$;

select 'ok 1 - ticket privacy, staff authorization, and unread receipts';
rollback;
