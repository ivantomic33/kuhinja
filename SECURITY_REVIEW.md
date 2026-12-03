# Security review — treuplate / kuhinja

Static review of the code, configuration, migrations and lock file as of 2026-12-03 (branch `main`, working tree). No database was contacted, no requests were sent to any running system, no exploit code was written.

## Findings per severity

| Severity | Count |
|----------|------:|
| Critical | 1 |
| High     | 0 |
| Medium   | 2 |
| Low      | 22 |
| **Total** | **25** |

## Application map

- **Stack:** Next.js 15.5 App Router (middleware, server actions, route handlers) on Vercel; Supabase (Postgres + RLS, Auth, Deno edge functions); pnpm.
- **Entry points:** pages under `app/`, server actions in `lib/**/actions.ts`, 22 route handlers under `app/api/`, 3 edge functions (`delete-account`, `digest-food-cost`, `send-purchase-order`), Paddle webhook, two Vercel cron routes.
- **Authentication:** Supabase Auth (email/password + Google OAuth) with SSR cookies; CAPTCHA (Turnstile) and DB-backed rate limits on login/register/forgot; admin panel needs an `app_admins` row, aal2 MFA and a fresh TOTP step-up for sensitive actions.
- **Authorisation:** default-deny route classification in `middleware.ts`; workspace roles cook < chef < manager < owner via `is_member` / `requireWorkspaceMember`; RLS enabled on every public table; ~155 SECURITY DEFINER functions, all with a fixed `search_path` and explicit EXECUTE grants.
- **User input:** forms → server actions (zod), JSON/multipart API routes, xlsx/csv uploads (magic-byte check + zip-bomb guard), OAuth callbacks, webhook bodies (signature verified), public share token `/r/[token]`.
- **Data stored:** recipes, ingredients, prices, stock, schedules with employee names, waste, purchase orders, supplier emails, legal consents, billing state, admin audit log, Google Business refresh tokens (AES-256-GCM).
- **Third parties:** Paddle, Cloudflare Turnstile, Sentry, Google Business Profile, Resend, Telegram.
- **Secrets/config:** environment variables (`.env.local` gitignored; `.env.example` tracked); service-role client used server-side only.

---

## Critical

### 1. Supabase service-role key committed to git history and pushed
- **Severity:** Critical — **Confirmed** that the key is present in history; whether it is still valid could not be checked.
- **Where:** `.env.example` (line 7 today is empty) in commits `66bb6b0` and `555dd47` (2026-11-25). `555dd47` is reachable from `main` and `origin/main`; `66bb6b0` is on several `origin/*` branches (`ci/quality-checks`, `ux/workspace-navigation`, …). Remote: GitHub `origin`.
- **What is wrong:** `SUPABASE_SERVICE_ROLE_KEY` held a JWT with `"role":"service_role"` for the same project as the anon key, valid until 2036+ (`exp` 2110618252). A later commit blanked the value, but the history still has it.
- **Attacker gain:** Anyone with read access to the repository (or a clone or fork of it) bypasses all RLS: they can read and modify every table, delete users, and use the Auth admin API.
- **Fix:** Rotate first. In Supabase, roll the JWT secret, or move to the new `sb_secret_…` API keys and disable the legacy JWT keys; then update Vercel and the edge-function secrets. Rolling the JWT secret also changes the anon key and ends all sessions. Then remove the value from history on every branch (`git filter-repo`) and force-push. Add a secret scanner (gitleaks or GitHub push protection) to CI.

---

## Medium

### 2. Password can be changed from any session without re-authentication
- **Severity:** Medium — **Confirmed**
- **Where:** `lib/auth/actions.ts:336-381` (`resetPasswordAction`)
- **What is wrong:** The action only calls `requireActionUser()` and then `auth.updateUser({ password })`. It does not check that the session came from a recovery link, and it does not ask for the current password. Any signed-in session can set a new password. The Supabase "Secure password change" setting could mitigate this, but it is not in the repo and could not be verified.
- **Attacker gain:** Someone with brief access to a logged-in session (a shared kitchen tablet, or a stolen cookie, see #3) can take the account over permanently and lock the owner out.
- **Fix:** Allow the call only for recovery sessions (check `amr` contains `recovery` / `otp` in the JWT, or a short-lived server-set flag from `/auth/callback`). For normal sessions require the current password, or `reauthenticate()` with a nonce. Enable "Secure password change" in Supabase Auth.

### 3. Auth session cookies are readable by JavaScript
- **Severity:** Medium — **Confirmed** (documented trade-off)
- **Where:** `lib/supabase/cookie-options.ts:6-17` (`httpOnly: false`)
- **What is wrong:** The Supabase access and refresh tokens sit in cookies that `document.cookie` can read, so `createBrowserClient` can use them. The nonce/strict-dynamic CSP lowers the XSS risk but does not remove it.
- **Attacker gain:** Any XSS, or a malicious script injected through a dependency, can steal the refresh token and keep the session from elsewhere. Combined with #2 that becomes a full account takeover.
- **Fix:** Keep the session server-side. Do the browser client's work through server actions or route handlers, set `httpOnly: true`, and stop instantiating `createBrowserClient` with the auth cookie. If that cannot be done, shorten the JWT expiry and turn on refresh-token reuse detection in Supabase.

---

## Low

### 4. Auth rate limiter fails open and skips requests without a key
- **Severity:** Low — **Confirmed**
- **Where:** `lib/security/rate-limit.ts:47-69`
- **What is wrong:** `hitRateLimit` returns "allowed" when the value is null (line 54), when the RPC returns an error (lines 62-64), and when it throws (line 69).
- **Attacker gain:** While the DB or the RPC is failing, the login, register and reset limits are gone, and brute force falls back to Supabase's own limits only.
- **Fix:** Fail closed for the login, register and forgot rules (return a 429 or "try again"), and log the event. Bucket a missing IP under one shared key instead of skipping it.

### 5. Rate-limit HMAC key falls back to a constant and reuses the service-role key
- **Severity:** Low — **Confirmed**
- **Where:** `lib/security/rate-limit.ts:41`
- **What is wrong:** `secret = SUPABASE_SERVICE_ROLE_KEY ?? "rate-limit"`. When the env var is missing, the keys that protect stored IPs and emails are hashed with a public constant. The service-role credential is also used for a second purpose.
- **Attacker gain:** Whoever reads `tenant_private.auth_rate_limits` can brute-force the hashes back to IPs and emails when the constant is in use. Rotating the service-role key also silently resets every rate-limit bucket.
- **Fix:** Use a dedicated `RATE_LIMIT_HMAC_KEY` and throw at startup when it is missing.

### 6. Client IP trusts `x-forwarded-for` when `x-real-ip` is absent
- **Severity:** Low — **Confirmed** (affects only hosting other than Vercel)
- **Where:** `lib/security/client-ip.ts:8-15`
- **What is wrong:** The first `x-forwarded-for` hop is client-controlled unless a trusted proxy overwrites it.
- **Attacker gain:** Behind any other proxy, an attacker can rotate fake IPs and get past the per-IP login, register and forgot limits.
- **Fix:** Read only the header that the deployment platform sets. Make the fallback opt-in through an env flag that names the trusted proxy.

### 7. CAPTCHA accepts tokens without an action and turns itself off when unconfigured
- **Severity:** Low — **Confirmed**
- **Where:** `lib/security/captcha.ts:11-15`, `:63`
- **What is wrong:** `if (result.action && result.action !== action)` lets a token with no `action` through, so a token minted for another widget or flow can be replayed here. When either key is missing, CAPTCHA is off and only a console error is logged.
- **Attacker gain:** Tokens solved elsewhere for the same site key work on login and register. A missing env var in production silently removes the bot protection.
- **Fix:** Require `result.action === action` (and check `hostname`). In production, fail startup or refuse auth when the keys are missing.

### 8. Suspension/maintenance gate fails open when its RPC errors
- **Severity:** Low — **Confirmed**
- **Where:** `lib/admin/gate.ts:41-51`
- **What is wrong:** Any `app_request_gate` error returns `OPEN_GATE` (`suspended: false`). The Auth hook and Auth bans still apply; the comment says they are the primary enforcement.
- **Attacker gain:** A suspended user whose access token is still valid keeps app access for as long as the RPC fails.
- **Fix:** Fail closed for `suspended` (treat an error as suspended for non-admins), or at least for mutations in `requireActionUser`.

### 9. `requireWorkspaceMember` silently ignores a workspace the caller does not belong to
- **Severity:** Low — **Confirmed**
- **Where:** `lib/workspace/server.ts:102-139`
- **What is wrong:** When the caller passes a `workspaceId` they are not a member of, the function falls back to the cookie or the first membership instead of returning FORBIDDEN. Callers then act on `member.workspaceId`.
- **Attacker gain:** No access across tenants, but an action can land in a different workspace than the one the user meant (role changes, invites, exports). Mismatches like #10 also become easier to miss.
- **Fix:** If `workspaceId` is given and is not among the user's memberships, return `FORBIDDEN`.
- **Status:** Fixed — an explicit `workspaceId` the caller is not a member of returns `FORBIDDEN`.

### 10. Normativi data route checks the plan feature on one workspace and reads a venue from another
- **Severity:** Low — **Confirmed**
- **Where:** `app/api/normativi/data/route.ts:37-72` (compare `app/api/normativi/export/route.ts:89`, which does check)
- **What is wrong:** `venueId` is never checked against `member.workspaceId`. RLS (`recipes_select_chef`, `recipe_sales_select_chef`) still demands the chef role in the venue's own workspace, so no data leaks across tenants.
- **Attacker gain:** A chef in two workspaces gets norms for a workspace without the `accounting_norms` plan by passing a paid workspace's id (plan-gate bypass).
- **Fix:** Load the venue with `.eq("workspace_id", member.workspaceId)` and return 404 when it is missing, like the export route does.
- **Status:** Fixed — `venueInWorkspace` checks the venue against `member.workspaceId` in the data and export routes.

### 11. Managers can create other managers through invites
- **Severity:** Low — **Confirmed**
- **Where:** `lib/workspace/actions.ts:55-110`, `lib/auth/permissions.ts:9` (`INVITE_ROLES` includes `manager`), `supabase/migrations/20261205120200_workspaces_rls.sql:546-548`
- **What is wrong:** `canChangeMemberRole` (`lib/auth/permissions.ts:141-145`) and the RLS update policy forbid a manager from promoting anyone to manager. The invite path lets a manager invite a new member straight in as `manager`.
- **Attacker gain:** A manager can add extra manager accounts (for example a second address of their own) that the owner never approved, and those keep access after the original manager is demoted.
- **Fix:** Allow `manager` invites only when the actor is owner, both in `createInviteAction` and in the `workspace_invites` insert policy / `enforce_workspace_invite_limit` trigger.
- **Status:** Fixed — `createInviteAction` and the `workspace_invites_insert_manager` policy (migration `20270107120000`) allow manager invites only for owners.

### 12. RLS lets an owner promote others to owner, which the app forbids
- **Severity:** Low — **Confirmed**
- **Where:** `supabase/migrations/20261213120200_tenant_isolation.sql:58-71` vs `lib/auth/permissions.ts:138-139`
- **What is wrong:** The app blocks `nextRole = owner`, but the `workspace_members_update_manager` policy lets an owner set any role, and `authenticated` holds `UPDATE (role)`. A direct PostgREST call skips the app rule.
- **Attacker gain:** An owner session (including a hijacked one, see #2/#3) can mint additional co-owners. The last-owner guard then cannot stop that co-owner from removing the original owner.
- **Fix:** Add `role <> 'owner'` to the policy's `WITH CHECK` (unless the target is already owner), or move role changes into a definer RPC.
- **Status:** Fixed — `workspace_members_update_manager` WITH CHECK now has `role <> 'owner'` (migration `20270107120000`).

### 13. Plan change does not require the owner role, unlike cancellation
- **Severity:** Low — **Confirmed**
- **Where:** `app/api/billing/change-plan/route.ts:14-21` vs `app/api/billing/cancellation/route.ts:18`
- **What is wrong:** Change-plan only checks that the caller is the subscription's payer (`requireManageableSubscription`). Cancellation also requires `requireWorkspaceMember("owner")`.
- **Attacker gain:** A payer who has been demoted from owner can still change the workspace's plan, for example downgrade it and switch off the team's features.
- **Fix:** Add the same `requireWorkspaceMember("owner")` check before the plan change.
- **Status:** Fixed — change-plan requires `requireWorkspaceMember("owner")`.

### 14. Upload size limit can be bypassed with chunked bodies
- **Severity:** Low — **Confirmed**
- **Where:** `app/api/ingredients/import/route.ts:20-33`, `app/api/pos-import/parse/route.ts:32-48`
- **What is wrong:** The limit is checked against `Content-Length` only, and then `request.formData()` buffers the whole body. A request with `Transfer-Encoding: chunked` has no length header, and the 5 MB check on the file runs only after buffering. On Vercel the platform's 4.5 MB body limit applies; elsewhere it does not.
- **Attacker gain:** Any chef-role user can make a function instance buffer large bodies (memory pressure/DoS) on hosting without a body limit.
- **Fix:** Reject requests without `Content-Length`, or read `request.body` through a byte-counting stream that aborts above the limit.
- **Status:** Fixed — `lib/security/body-size.ts` refuses uploads without a Content-Length or above the limit; Node stops the body at the declared length.

### 15. Weak password policy
- **Severity:** Low — **Confirmed**
- **Where:** `lib/schemas/auth.ts:12-15`
- **What is wrong:** Minimum is 8 characters, with no maximum and no check against breached passwords. Supabase's own password settings are not in the repo.
- **Attacker gain:** Credential stuffing and guessing work better against short or common passwords on accounts that hold billing and staff data.
- **Fix:** Raise the minimum to 10–12, add `.max(72)` (bcrypt limit), and turn on leaked-password protection in Supabase Auth.

### 16. Google OAuth can start while sign-in is disabled
- **Severity:** Low — **Suspected** (depends on the Auth hook, which is not in the repo)
- **Where:** `lib/auth/actions.ts:423-433`, `app/auth/callback/route.ts:62-69`
- **What is wrong:** With `loginEnabled = false`, any `next` starting with `/admin` still starts Google OAuth. The callback signs non-admins out afterwards, but the code exchange has already run, so a new Google identity may already have been created in `auth.users`.
- **Attacker gain:** New accounts can be registered while sign-up and sign-in are switched off (for example during an incident).
- **Fix:** Block OAuth sign-ups in the Supabase Auth hook while the switch is off, or allow the admin exception only for existing admin emails.

### 17. Development Server Actions accept any `*.devtunnels.ms` origin
- **Severity:** Low — **Confirmed** (development only)
- **Where:** `next.config.ts:106-110`
- **What is wrong:** In dev, `serverActions.allowedOrigins` trusts every Microsoft dev-tunnel subdomain, and anyone can create one.
- **Attacker gain:** While a developer's dev server is exposed through a tunnel, a page on another tunnel can make cross-site Server Action calls with the developer's dev session.
- **Fix:** List the developer's exact tunnel host from an env var instead of the wildcard.
- **Status:** Fixed — dev Server Actions allow only `DEV_TUNNEL_HOST` (exact host) besides localhost.

### 18. `.env.example` still carries real project identifiers
- **Severity:** Low — **Confirmed**
- **Where:** `.env.example:1-4`, `:32`
- **What is wrong:** The tracked example file has the live Supabase project URL, its anon key, the Paddle sandbox client token and the production site URL. All are public by design, but they point straight at the production project.
- **Attacker gain:** Makes it trivial to target the production project's REST API and Auth directly. The actual impact depends on RLS, which looks strong.
- **Fix:** Replace them with placeholders, as the secret fields already are.
- **Status:** Fixed — Supabase URL, anon key, site URLs and the Paddle client token are placeholders. Sandbox price ids are left as they are.

### 19. Entitlements GET has side effects and returns the Paddle customer id
- **Severity:** Low — **Confirmed**
- **Where:** `app/api/billing/entitlements/route.ts:8-44`
- **What is wrong:** `GET` runs `syncPaddleSubscriptionForUser` (rate-limited) and has no origin check. SameSite=Lax cookies are sent on top-level GET navigations. The response includes `paddle_customer_id`.
- **Attacker gain:** A third-party page can trigger Paddle API syncs for a visiting user (low impact, rate-limited). The customer id is exposed to any script running in the page.
- **Fix:** Sync only on `POST` behind `assertAppOrigin`, and drop `paddle_customer_id` from the response if the client does not use it.
- **Status:** Fixed — GET is read-only; the Paddle sync runs only on POST behind `assertAppOrigin`; `paddle_customer_id` is no longer returned.

### 20. Print export writes HTML into an unsandboxed same-origin iframe
- **Severity:** Low — **Suspected**
- **Where:** `lib/schedule/exports-print.ts:33-51`
- **What is wrong:** `printDocument.body.innerHTML = html` runs in a same-origin iframe without `sandbox`. The callers seen pass escaped markup (`escapeMarkup`) or React-rendered DOM (`components/schedule/ScheduleReport.tsx:77`), so it is safe today, but this is a raw sink.
- **Attacker gain:** If a future caller passes an unescaped employee or location name, stored XSS runs with the app's origin and can read the session cookies (#3).
- **Fix:** Add `sandbox="allow-modals allow-same-origin"` without `allow-scripts`, or build the print DOM with `textContent` / `cloneNode`.
- **Status:** Fixed — the print iframe has `sandbox="allow-same-origin allow-modals"` (no scripts).

### 21. Edge-function secret comparison has no minimum length
- **Severity:** Low — **Confirmed**
- **Where:** `supabase/functions/_shared/secret.ts:7-20` (used by `supabase/functions/digest-food-cost/index.ts:36-38`)
- **What is wrong:** `secretsMatch` accepts any non-empty secret. Unlike `sameSecret` in `lib/admin/alert-format.ts`, it does not enforce at least 16 characters.
- **Attacker gain:** If `FOOD_COST_DIGEST_SECRET` is set to something short, it can be guessed, which allows triggering digest runs and claiming the day's `digest_runs` slot for every workspace.
- **Fix:** Return false when `expected.length < 32`, as `sameSecret` does.
- **Status:** Fixed — `secretsMatch` returns false when the configured secret is shorter than 32 characters.

### 22. CSP allows any Paddle subdomain
- **Severity:** Low — **Confirmed**
- **Where:** `lib/security/csp.ts:61`, `:73`
- **What is wrong:** `connect-src` and `frame-src` allow `https://*.paddle.com` instead of the specific checkout and API hosts.
- **Attacker gain:** If injected script runs, it can send data to any Paddle-hosted subdomain, or frame one, without a CSP violation.
- **Fix:** List the exact hosts the Paddle.js version uses (for example `checkout.paddle.com`, `sandbox-checkout.paddle.com`, `checkout-service.paddle.com`).
- **Status:** Fixed — CSP lists the exact Paddle.js v2 hosts (api, create-checkout, cdn, buy; production and sandbox).

### 23. Public schedule share links never expire
- **Severity:** Low — **Confirmed**
- **Where:** `supabase/migrations/20261120120000_schedule.sql:94-101`, `supabase/migrations/20261230120000_schedule_shift_times.sql:78-94`
- **What is wrong:** `schedule_share_links` has no `expires_at`. `schedule_public(token)` (granted to `anon`) works until someone revokes the link. Tokens are random UUIDs stored in plaintext.
- **Attacker gain:** A forwarded or leaked link keeps showing staff first names and shifts long after the week has passed.
- **Fix:** Add `expires_at` (for example the week's Sunday plus 14 days) and check it in `schedule_public`. Optionally store a hash of the token.
- **Status:** Fixed — generated `expires_at` (`monday + 20`, the Sunday + 14 days), checked in `schedule_public` (migration `20270108120000`). Tokens are still stored in plaintext.

### 24. Legal-consent evidence is user-controlled
- **Severity:** Low — **Confirmed**
- **Where:** `supabase/migrations/20261213120100_rls_uid_cache.sql:101-103`, `lib/legal/consent.ts:29-48`, `lib/schemas/legal.ts:5-10`
- **What is wrong:** `version` and `accepted_at` come from `user_metadata`, which users can edit themselves, and the insert policy checks only `user_id`. Users can therefore record any version and any timestamp. The service-role retry (`consent.ts:63-83`) writes the same user-supplied values.
- **Attacker gain:** Consent records cannot be relied on as evidence (backdated acceptance, or acceptance of a version that never existed).
- **Fix:** Set `accepted_at default now()` and ignore the client value. Validate `version` against the current document versions in a definer RPC or a CHECK against a versions table.
- **Status:** Fixed — a trigger sets `accepted_at = now()` on every insert; the app records only versions equal to `LEGAL_VERSIONS` (migration `20270108120000`). A direct PostgREST insert can still record an unknown version string, which no consent check accepts.

### 25. Unmaintained and older dependency lines
- **Severity:** Low — **Suspected** (lock file reviewed offline; no advisory database queried)
- **Where:** `package.json`; `pnpm-lock.yaml:2006` (`exceljs@4.4.0`), `:3367` (`unzipper@0.10.14`), `:2243` (`inflight@1.0.6`), `:934` (`@sentry/nextjs@8.55.2`)
- **What is wrong:** `exceljs` has been unmaintained since 2023 and pulls in old `unzipper`, `fstream`, `archiver@5` and `glob@7`/`inflight`. It parses untrusted uploads. `@sentry/nextjs` is on the previous major.
- **Attacker gain:** Future parser bugs in the xlsx/zip stack will not be patched upstream. The zip guard in `lib/pos-import/zip-guard.ts` reduces but does not remove this risk.
- **Fix:** Run `pnpm audit` in CI. Plan a move to a maintained xlsx reader, or keep the upload parser isolated. Upgrade Sentry to the current major.
- **Status:** Open — CI already runs `pnpm audit` (`--prod --audit-level high` and `--audit-level moderate`). Still to do: replace `exceljs` (unmaintained; old `unzipper`/`fstream`/`archiver@5`/`glob@7`/`inflight` parse untrusted uploads, so keep `lib/pos-import/zip-guard.ts` in front of it) and upgrade `@sentry/nextjs` 8 → current major.

---

## Checked and found sound (no finding)

The following were traced and looked correct:
- Open-redirect guard and auth-origin handling.
- Paddle webhook signature check.
- Cron secret comparison (constant time, minimum length).
- Invite tokens: hashed, 7-day TTL, email-bound acceptance with row locks.
- OAuth state plus a role re-check in the Google callback.
- AES-GCM token encryption with the workspace id as AAD.
- Account deletion: verified token, recent sign-in check, billing lock.
- `send-purchase-order` recipient pinning.
- Upload magic-byte checks and the zip-bomb guard.
- JSON-LD escaping.
- Sentry scrubbing.
- RLS enabled on all 67 tables; the two extra schemas are revoked from `anon` and `authenticated`.
- No SECURITY DEFINER function without `search_path`.
- No `using (true)` policies.
- Invite insert policy and trigger.
- `workspace_members` update and delete policies for managers.
- Admin RPC grants.
- `published_recipe_allergens` gating.

## Not reviewed or not verified

- **Whether the leaked service-role key (#1) is still valid**, and whether the GitHub repository is public. Checking either would have meant contacting a live system.
- **Live database state:** the actual RLS policies, grants, Auth hook and functions in the deployed project were not compared with the migrations. `supabase/migrations.sql` (the tracked dump) was spot-checked for data only. `supabase/migrations.rar` (untracked archive) was not opened.
- **Supabase Auth settings:** there is no `supabase/config.toml` in the repo, so secure password change, leaked-password protection, OTP and JWT expiry, refresh-token reuse detection, the redirect URL allowlist and the custom Auth hook source could not be checked.
- **Vercel project settings:** environment variable scoping, preview deployment protection, firewall and body limits.
- **Known-CVE matching** for the lock file: no `pnpm audit` or advisory lookup was run, because that queries the registry.
- **Client components and pages** were reviewed only for raw HTML sinks (`dangerouslySetInnerHTML`, `innerHTML`), not line by line. Several server-action files (`lib/support/*`, `lib/exports/*`, `lib/venues/*`, `lib/plan/*`, `lib/purchase-orders/*`) were reviewed through their auth helpers and grep, not in full.
- The contents of `.worktrees/` and the other local branches were not reviewed, apart from the git-history secret scan.
