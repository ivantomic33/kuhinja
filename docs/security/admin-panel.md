# Admin panel (/admin) — operations and security

Internal control panel for TreuPlate staff. Separate from the in-app workspace
roles (Vlasnik/Chef/…): an admin is a row in `public.app_admins` with role
`owner` (Vlasnik), `support` (Podrška) or `reader` (Čitalac).

## Layers (none of them alone is the boundary)

| Layer | What it enforces |
| --- | --- |
| `middleware.ts` / `lib/auth/routes.ts` | Admin URLs return 404 unless the caller has an active admin role. A well-formed invitation link can take an invitee to sign-in. Admin responses carry `noindex`, `no-store` and `no-referrer` headers. The panel URL is omitted from public crawler lists. |
| `app/(admin)/admin/(panel)/layout.tsx` + every page (`lib/admin/page.ts`) | `admin_me()` role + `aal2`; per-page minimum role; denied pages render only the denied card (no data). |
| Server actions (`lib/admin/actions.ts`) | `requireAdminAction(minRole, { stepUp })`, strict zod schemas (unknown fields rejected), required reason, exact type-in words. |
| SQL (`20261227120300_admin_panel_rpcs.sql`) | Every RPC is `SECURITY DEFINER`, `search_path = ''`, calls `admin_require(role, step_up)` which re-checks `app_admins`, `aal2` and (for dangerous actions) a TOTP `amr` entry newer than 300 s. Writes the append-only audit row. |
| Auth hooks | Registration closed / login disabled / suspended are enforced in GoTrue too (see below). |
| Kitchen app | `ProtectedAppShell` → `/odrzavanje` for maintenance/suspension; `requireActionUser()` refuses mutations for suspended users and (non-admins) during maintenance. |

`admin_audit_log` is append-only: UPDATE/DELETE/TRUNCATE are blocked by a
trigger for every role including `service_role`.

The service-role key is used only in server actions after the checks above,
for Auth admin calls SQL cannot do (ban/unban on suspension) and for the
auth rate limiter RPC. E-mail confirmation can no longer be switched off
(pre-account takeover, see `audit-2026-12.md` #2). It is never imported by
`components/admin` or `app/(admin)` (a vitest check enforces this).

## Deployment checklist (one time — not done by the migrations)

Tick every line, in order. Nothing here is automated; do it in the Supabase
Dashboard of the target project.

- [ ] **Migrations** — apply `supabase/migrations/20261227120000…20261227120300`
      in order in the SQL editor (each file is editor-safe: one `DO` block).
- [ ] **Hook 1** — Authentication → Hooks → **Before user created** → Postgres
      function `public.auth_hook_before_user_created`.
- [ ] **Hook 2** — Authentication → Hooks → **Customize access token (JWT)
      claims** → `public.auth_hook_custom_access_token`.
      The migration already grants `usage on schema public` and `execute` to
      `supabase_auth_admin`. Without the hooks the app layer still blocks
      register/login/suspended users, but direct GoTrue API calls are not.
- [ ] **TOTP** — Authentication → Multi-Factor → enable **TOTP** (required for `/admin`).
- [ ] **First owner** — the owner has registered **and confirmed** the e-mail;
      run the first-owner script (below), sign in, enroll TOTP on `/admin/2fa`.
- [ ] **Verify hooks** — run the curl tests below (closed → 403, open → OK),
      then switch registration/login back to the intended state in `/admin`.
- [ ] **Verify fail-open** — Logs → Postgres: there must be no
      `auth_hook_custom_access_token failed open` warnings after the tests.

### Access-token hook fails open (M4)

Any unexpected error inside `auth_hook_custom_access_token` (missing table,
changed column, bad cast …) is caught (`exception when others`), logged as a
Postgres **warning** `auth_hook_custom_access_token failed open: <message>
(<sqlstate>)` and the original claims are returned — a broken hook must not
lock every user, including admins, out of sign-in and token refresh. During a
failure the suspension/login-off checks are enforced only by the app layer
(login action, auth callback, request gate), so treat that warning in the
Postgres logs as an incident. The before-user-created hook is not wrapped: if
it fails, sign-ups fail (fail closed), sign-ins are unaffected.

### curl tests for both hooks

Placeholders only — export them in your shell; never paste real keys into
files, tickets or chat. Use the **anon** key (public), never the service-role
key. Use a throwaway inbox you control and a separate **non-admin** test user.

```bash
export SUPABASE_URL="https://<project-ref>.supabase.co"
export SUPABASE_ANON_KEY="<anon-key>"
export TEST_EMAIL="<throwaway+hook1@your-domain>"
export TEST_USER_EMAIL="<existing-non-admin-test-user@your-domain>"
export TEST_USER_PASSWORD="<its-password>"
```

**1. Before user created** — in `/admin/pristup` set *Registracija* to closed:

```bash
curl -sS -X POST "$SUPABASE_URL/auth/v1/signup" \
  -H "apikey: $SUPABASE_ANON_KEY" -H "Content-Type: application/json" \
  -d "{\"email\":\"$TEST_EMAIL\",\"password\":\"Throwaway-Pass-123!\"}"
# expected: HTTP 403, message "Registracija je trenutno zatvorena"; no user created
```

Open registration again and repeat with a new `TEST_EMAIL` → HTTP 200 (user
created / confirmation mail sent). Delete the throwaway user afterwards.

**2. Customize access token** — in `/admin/pristup` set *Prijava* to disabled:

```bash
curl -sS -X POST "$SUPABASE_URL/auth/v1/token?grant_type=password" \
  -H "apikey: $SUPABASE_ANON_KEY" -H "Content-Type: application/json" \
  -d "{\"email\":\"$TEST_USER_EMAIL\",\"password\":\"$TEST_USER_PASSWORD\"}"
# expected: HTTP 403, message "Prijava je trenutno isključena"
```

The same call for an **admin** account must still succeed (admins can always
sign in). Enable login again → the non-admin call returns HTTP 200 with an
`access_token`. A suspended test account returns 403 "Nalog je suspendovan"
both for `grant_type=password` and for
`grant_type=refresh_token` (`-d "{\"refresh_token\":\"<refresh-token>\"}"`).
Do not paste the returned tokens anywhere.

SQL-only smoke test (SQL editor, no network; returns `{"claims": …}` or `{"error": …}`):

```sql
select public.auth_hook_custom_access_token(jsonb_build_object(
  'user_id', '<test-user-uuid>', 'authentication_method', 'password',
  'claims', jsonb_build_object('sub', '<test-user-uuid>')));
```

### service_role hygiene (L4)

`service_role` (bypasses RLS) has **no** `EXECUTE` on the internal helpers
(`admin_*`, `app_admin_*`, `is_app_admin*`, `is_user_suspended`,
`app_settings_repair`, `app_request_gate`, `active_manual_entitlement`, the
hooks, …) and no `INSERT/UPDATE/DELETE/TRUNCATE` on the admin tables. All
admin writes go through the audited definer RPCs (or the SQL editor as
`postgres`). The app's service-role client only calls the Auth admin API
(ban/unban, confirmed createUser). Kept: `app_public_settings()` for every
role and `billing_entitlement_row()` (invoker; its callers are definer).

Optional (§18 Q14/Q15 defaults, needs confirmation): the expiry of
“confirmation off” and maintenance auto-off is applied on read by
`app_settings_repair()` (called from `app_public_settings()` / the request
gate). A `pg_cron` job calling `select public.app_settings_repair();` every
minute makes it exact even with no traffic; it is not created by the migrations.
`SUPABASE_MANAGEMENT_TOKEN` (toggling the project's own “Confirm email”
setting through the Management API) is **not** used; the hook-based approach is
preferred. Do not add it unless decided.

## First owner (one-time, never automatic)

`supabase/ops/first-owner.sql` — replace `OWNER_EMAIL@example.com` with the
owner's e-mail locally (do not commit the real address), make sure that user
has registered and confirmed, and run it once in the SQL editor (it refuses an
unconfirmed e-mail, like `admin_accept_invite`). It refuses to
run if another owner exists, is idempotent and writes an
`admin.bootstrap_owner` system audit row. Then sign in, open `/admin`, and
enroll TOTP on `/admin/2fa`.

## Break-glass (only owner lost the TOTP device)

There is no app-level bypass. `ADMIN_BREAK_GLASS_UNTIL` is documented only
(needs confirmation) and is not read by the code. Procedure, in the SQL editor
as the dashboard role:

```sql
-- 1. Remove the lost TOTP factor of the owner (they re-enroll on /admin/2fa).
delete from auth.mfa_factors f
using auth.users u
where f.user_id = u.id and lower(u.email) = lower('OWNER_EMAIL@example.com');
-- 2. Leave a trace in the audit log.
select public.admin_audit_system('admin.break_glass', 'Uklonjen 2FA faktor vlasnika (break-glass)',
  'Izgubljen uređaj za 2FA', '{}'::jsonb);
```

Do this only after verifying the person out-of-band.

## Defaults that need confirmation (§18)

Role enum `owner/support/reader`; MRR from list prices (Paddle amount is not
stored; yearly ÷ 12); step-up on manual grants and invites; exact type-in words
(REGISTRACIJA, PRIJAVA, POTVRDA, ODRŽAVANJE, SUSPENDUJ); manual “Free” = revoke;
unsuspend by owner + support with reason; append-only notes; support may export
CSV; owner invites support/reader only; banner dismissal per user; providers
from `auth.identities`.

## Not implemented

* **“Uđi kao korisnik” (impersonation, §9.9)** — deferred. Proposed design: an
  owner-only, step-up action issues a signed, httpOnly, 30-minute ticket
  (`HttpOnly; Secure; SameSite=Strict`, audience `/`), the kitchen loaders read
  the target's data through a dedicated read-only service path, and a global
  mutation guard in `requireActionUser()` refuses every write while the ticket
  is present; start/end are audited. Needs review before implementation.

## Admin invites (L1/L2)

`admin_accept_invite` accepts only a signed-in user whose e-mail is
**confirmed** (`auth.users.email_confirmed_at is not null`) and matches the
invite. Demoting an owner (`admin_set_role` to support/reader) or removing an
admin (`admin_remove`) revokes every pending invite that admin created; the
count is in the audit row (`metadata.revoked_invites`).

## Secret scanning (pre-commit)

`secretlint` (devDependency, config `.secretlintrc.json`, ignores
`.secretlintignore` + `.gitignore`) checks the recommended rules plus Supabase
JWT / `sb_secret_` keys, Paddle API keys / webhook secrets and real values
assigned to `SUPABASE_SERVICE_ROLE_KEY`, `PADDLE_API_KEY`,
`PADDLE_ACCESS_SECRET`, `PADDLE_WEBHOOK_SECRET`. Output is masked (never run it
with `--no-maskSecrets`). `.env.local` / `.env*.local` are never scanned.

* `pnpm lint:secrets` — whole working tree.
* `pnpm lint:secrets:staged` — only files staged for commit (pre-commit).

The hook is committed as `.githooks/pre-commit` (runs
`node scripts/check-staged-secrets.mjs`). No hook manager is used: the
`prepare` script (`scripts/install-git-hooks.mjs`, runs on every `pnpm install`)
sets `git config core.hooksPath .githooks` in a git checkout and silently does
nothing in CI/Vercel or without git. Manual enable: `git config core.hooksPath .githooks`.
When committing the hook for the first time, keep it executable for
macOS/Linux clones: `git add --chmod=+x .githooks/pre-commit`.

A finding blocks the commit. If a real secret was ever committed or pushed,
**rotate it first** (removing it from the next commit does not remove it from
history).
