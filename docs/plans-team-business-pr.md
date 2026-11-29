# Phase 1: database plan model

Adds `20261220120000_plans_team_business.sql` without editing historical migrations. It follows the current tenant isolation and premium feature guard migrations (`20261213120200`, `20261213120300`), which are newer than the prerequisite named in the phase brief.

## Behavior and decisions

- Canonical subscription plans: free, starter, pro, team, business. Existing advanced values in subscriptions.plan_key, subscriptions.paid_access_plan and profiles.plan become business. BEFORE triggers normalize future legacy input, including existing Paddle webhook snapshots, before constraints run.
- `profiles_plan_check` excludes advanced. The unrelated legacy premium alias remains accepted so this phase does not invalidate existing profile data.
- `plan_member_limit(text)` supplies 1/3/10/15/25 seats. Workspace invitation creation and acceptance share that limit through `tenant_private.workspace_member_limit`, retaining row locking and pending-seat reservations.
- Q1 default: allergens is Starter+. Q2 default: Business has a hard 25-seat limit. POS import and accounting norms are Pro+. Business has unlimited locations (`null`); every other plan has one.
- Advanced historically received Team schedule rights (rank 3); it maps to Business rights (rank 4). Note that the current repository's `20261213120300_premium_feature_guards.sql` already changed Advanced to rank 4, so this PR preserves that newer behavior while adding canonical Team/Business ranks.
- No Paddle catalog changes or price-ID migration in this phase.

## Deployment dependency

Deploy together with phase 2. That application update is now present in this working tree: the billing schema accepts the five canonical plans and the matrix limits Team to one location. See `docs/canonical-billing-pr.md`. Deploying only the SQL change alongside the older application would break entitlement parsing for former legacy-tier customers.

## Validation

- Added SQL tests for legacy input and existing-row backfill, canonical constraints, all seat limits and schedule ranks, feature thresholds, locations, invitation reservations/admission, cross-user denial and service-role access.
- `supabase test db`: blocked, Supabase CLI is absent. Docker and `supabase/config.toml` are also absent in this checkout. SQL tests have not been executed.
- `pnpm db:types`: attempted and failed because Supabase CLI is absent. Restored the file after shell redirection and manually synchronized subscription plan unions and the new RPC signature; this is not a generated schema verification. Regenerate from a migrated local stack before merge.
- Baseline `pnpm lint`: passed with two existing warnings (start-checkout.ts, next.config.ts).
- Baseline `pnpm typecheck`: failed in recipe-food-cost.presentation.test.ts (missing description at lines 22 and 34). After the type update, only the same failures remain.
- Baseline `pnpm test`: 420 passed, 3 failed. Existing failures: missing /privacy classification in auth/routes.test.ts, and URL fallback assertions in seo/site.test.ts and seo/p7.test.ts.
- Focused entitlement tests after the changes: `pnpm exec vitest run lib/plan/entitlements.stock.test.ts lib/billing/entitlements-server.test.ts` passed (9/9). `git diff --check` passed. Independent static review found no concrete defects; it does not establish SQL runtime correctness.
- CI does **not** run `supabase test db`; its Supabase types job is commented out. A green CI run cannot substitute for local database validation.

Before merge, run `supabase test db` and `pnpm db:types` with a working local Supabase stack, then re-run the project checks. Phase 1's completion criteria remain unmet until those checks pass.
