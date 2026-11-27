alter table public.subscriptions add column stripe_event_at timestamptz;

create function public.apply_stripe_subscription_event(
  p_event_id text,
  p_type text,
  p_occurred_at timestamptz,
  p_customer_id text,
  p_metadata_user_id uuid,
  p_previous_status text,
  p_subscription jsonb
)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_processed_at timestamptz;
  v_user uuid;
  v_snapshot public.subscriptions;
  v_outcome text := 'ignored';
begin
  insert into public.stripe_events (id, type) values (p_event_id, p_type)
  on conflict (id) do nothing;
  select e.processed_at into strict v_processed_at
  from public.stripe_events e where e.id = p_event_id for update;
  if v_processed_at is not null then return 'duplicate'; end if;

  -- Serialize new customer bindings and all changes for one Stripe customer.
  perform pg_advisory_xact_lock(hashtextextended(p_customer_id, 0));
  select p.id into v_user from public.profiles p
  where p.stripe_customer_id = p_customer_id for update;

  if v_user is null and p_metadata_user_id is not null then
    update public.profiles p set stripe_customer_id = p_customer_id
    where p.id = p_metadata_user_id and p.stripe_customer_id is null
    returning p.id into v_user;
  end if;

  if v_user is not null and (p_metadata_user_id is null or v_user = p_metadata_user_id) then
    v_snapshot := jsonb_populate_record(null::public.subscriptions, p_subscription);

    insert into public.subscriptions as previous (
      user_id, stripe_customer_id, stripe_subscription_id, stripe_price_id,
      plan_key, status, stripe_event_at,
      current_period_start, current_period_end, trial_end, cancel_at_period_end
    ) values (
      v_user, p_customer_id, v_snapshot.stripe_subscription_id, v_snapshot.stripe_price_id,
      'free', v_snapshot.status, p_occurred_at,
      v_snapshot.current_period_start, v_snapshot.current_period_end, v_snapshot.trial_end,
      coalesce(v_snapshot.cancel_at_period_end, false)
    )
    on conflict (stripe_subscription_id) do update set
      stripe_price_id = coalesce(excluded.stripe_price_id, previous.stripe_price_id),
      status = excluded.status,
      stripe_event_at = excluded.stripe_event_at,
      current_period_start = coalesce(excluded.current_period_start, previous.current_period_start),
      current_period_end = coalesce(excluded.current_period_end, previous.current_period_end),
      trial_end = excluded.trial_end,
      cancel_at_period_end = excluded.cancel_at_period_end
    where previous.user_id = excluded.user_id
      and previous.stripe_customer_id = excluded.stripe_customer_id
      and (previous.status not in ('canceled', 'incomplete_expired') or previous.status = excluded.status)
      and (previous.stripe_event_at is null or previous.stripe_event_at < excluded.stripe_event_at
        or (previous.stripe_event_at = excluded.stripe_event_at
          and (
            excluded.status = 'canceled'
            or previous.status = p_previous_status
            or (p_type <> 'customer.subscription.created'
              and p_previous_status is null and previous.status = excluded.status)
          )));

    if found then v_outcome := 'processed'; end if;
  end if;

  update public.stripe_events set processed_at = now(), attempts = attempts + 1 where id = p_event_id;
  return v_outcome;
end
$$;

revoke all on function public.apply_stripe_subscription_event(text, text, timestamptz, text, uuid, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.apply_stripe_subscription_event(text, text, timestamptz, text, uuid, text, jsonb)
  to service_role;
