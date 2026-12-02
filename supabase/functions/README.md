# Supabase Edge Functions

## CORS

Browser-callable functions (`delete-account`, `send-purchase-order`) only answer origins
from `ALLOWED_ORIGINS` (comma separated) or `SITE_URL`; set
`CORS_ALLOW_LOCALHOST=true` for local development. Without these secrets no browser origin
is allowed. `digest-food-cost` is scheduler-only and sends no CORS headers.

```bash
supabase secrets set ALLOWED_ORIGINS=https://your-production-origin
```

Checkout, customer portal i potpisani Paddle događaji koriste Next.js rute opisane u [vodiču za naplatu](../../docs/billing.md).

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

The function verifies the caller with Supabase Auth, checks for a session created within five minutes, cancels the caller's Paddle subscriptions, and invokes the deletion transaction. Refreshing a session token does not reset its age.

Run the integration test with the Next.js app, Supabase and `psql` available
locally. Start the app with the same local Supabase configuration as the test.
`DELETE_ACCOUNT_TEST_APP_URL` defaults to `http://localhost:3000`.

```bash
pnpm dev
node --env-file=.env.local --test supabase/tests/delete-account.mjs
```
