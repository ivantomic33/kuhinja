alter table public.support_tickets
  add column if not exists status text not null default 'waiting_support'
  check (status in ('waiting_support', 'waiting_user', 'resolved'));

update public.support_tickets t set status = 'waiting_user'
where t.status = 'waiting_support'
  and not exists (
    select 1 from pg_trigger where tgrelid = 'public.support_ticket_messages'::regclass
      and tgname = 'support_ticket_follow_message'
  )
  and (select m.sender from public.support_ticket_messages m
       where m.ticket_id = t.id order by m.created_at desc, m.id desc limit 1) = 'support';

create index if not exists support_tickets_waiting_idx
  on public.support_tickets (id) where status = 'waiting_support';

create or replace function public.support_ticket_follow_message()
returns trigger language plpgsql set search_path = '' as $$
begin
  update public.support_tickets set status =
    case when new.sender = 'support' then 'waiting_user' else 'waiting_support' end
  where id = new.ticket_id;
  return new;
end
$$;
revoke all on function public.support_ticket_follow_message() from public, anon, authenticated, service_role;

drop trigger if exists support_ticket_follow_message on public.support_ticket_messages;
create trigger support_ticket_follow_message after insert on public.support_ticket_messages
  for each row execute function public.support_ticket_follow_message();

create or replace function public.support_ticket_resolve(p_ticket_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_require('support');
  update public.support_tickets set status = 'resolved'
  where id = p_ticket_id and status <> 'resolved';
  if found then
    perform public.admin_audit_write('support.resolve', 'Tiket je rešen', 'Korisnička podrška', 'support_ticket', p_ticket_id::text);
  end if;
end
$$;
revoke all on function public.support_ticket_resolve(uuid) from public, anon, authenticated, service_role;
grant execute on function public.support_ticket_resolve(uuid) to authenticated;
