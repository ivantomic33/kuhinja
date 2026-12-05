-- One row per (campaign, recipient) so a re-run after a timeout or a double click
-- never emails the same user twice. campaign_key = sha256 of subject + text.
-- Written only by the server with the service role.

create table if not exists public.marketing_campaign_sends (
  campaign_key text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (campaign_key, user_id)
);

alter table public.marketing_campaign_sends enable row level security;
revoke all on table public.marketing_campaign_sends from public, anon, authenticated;
grant select, insert, delete on table public.marketing_campaign_sends to service_role;
