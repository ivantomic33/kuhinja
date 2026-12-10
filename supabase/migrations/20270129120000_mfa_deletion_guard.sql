-- Update 2.1, group 1 (S1): account deletion needs an aal2 session when the user
-- has a verified second factor. The API route and the delete-account Edge Function
-- already refuse aal1 (MFA_REQUIRED); this is the same rule in the database, so a
-- caller holding the service key cannot authorize a deletion with a password-only session.
-- is_member and the other definer entry points already check mfa_satisfied()
-- (20270120120000_api_mfa.sql); admin_require is untouched (already aal2).
-- Body copied from 20261204121400_billing_delete_preflight.sql; only the aal clause is new.

create or replace function public.authorize_billing_account_deletion(
  p_user_id uuid, p_session_id uuid, p_token uuid
) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.billing_locks set authorized_session_id = p_session_id
    where key = 'customer:' || p_user_id::text and token = p_token and expires_at > clock_timestamp()
    and exists (
      select 1 from auth.sessions s
      where s.id = p_session_id and s.user_id = p_user_id
        and s.created_at between clock_timestamp() - interval '5 minutes' and clock_timestamp()
        and (s.not_after is null or s.not_after > clock_timestamp())
        and (
          s.aal = 'aal2'
          or not exists (
            select 1 from auth.mfa_factors f
            where f.user_id = p_user_id and f.status = 'verified'
          )
        )
    );
  return found;
end
$$;

revoke all on function public.authorize_billing_account_deletion(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.authorize_billing_account_deletion(uuid, uuid, uuid) to service_role;
