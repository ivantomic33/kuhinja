# Supabase Edge Functions

## CORS

The browser-callable function (`delete-account`) only answers origins
from `ALLOWED_ORIGINS` (comma separated) or `SITE_URL`; set
`CORS_ALLOW_LOCALHOST=true` for local development. Without these secrets no browser origin
is allowed.

```bash
supabase secrets set ALLOWED_ORIGINS=https://your-production-origin
```

Checkout, customer portal i potpisani Paddle događaji koriste Next.js rute.

## Account deletion

The web app sends account deletion requests to `POST /api/account/delete` on
Next.js. The route uses the app's Supabase and Paddle configuration and the
database account-deletion RPCs.

### Legacy Edge Function

Apply the database migrations before deploying the Edge Function.

```bash
supabase functions deploy delete-account
supabase secrets set --env-file <billing-env-file>
```

Set `PADDLE_API_KEY` and `PADDLE_ENVIRONMENT` in the Edge environment. Use `sandbox` for testing and `live` for production. Supabase provides its URL, anon key, and service role key.

The legacy deletion function also requires `RATE_LIMIT_HMAC_KEY` (at least 32 characters,
the same value as the Next.js deployment) and the `auth_rate_limit_hit` migration.
It accepts at most 1 KiB of JSON and five attempts per user in fifteen minutes.
If rate-limit storage or its key is unavailable, deletion is refused.

The function verifies the caller with Supabase Auth, checks for a session created within five minutes, cancels the caller's Paddle subscriptions, and invokes the deletion transaction. Refreshing a session token does not reset its age.
