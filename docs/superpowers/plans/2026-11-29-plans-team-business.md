# Phase 1: database plans

> Execution: inline, following the user's phase 1 specification and phase 0 defaults.

Goal: canonical free/starter/pro/team/business storage and SQL entitlements, with advanced accepted only as a legacy input.

Approach: append `20261220120000_plans_team_business.sql`; copy the latest function bodies, including tenant isolation and premium feature guards. Normalize legacy writes with BEFORE triggers so existing Paddle writers continue working until phase 2. Keep the existing premium profile alias; remove advanced from stored-value constraints. Do not change old migrations or the billing client in this phase.

- [x] Add SQL regression tests for normalization, limits 1/3/10/15/25, ranks 0–4, feature flags, locations, invitation admission and authorization.
- [x] Add migration: backfill three columns, update constraints, introduce `plan_member_limit(text)`, recreate latest entitlement/feature/invite functions and stock policy.
- [ ] Run local database tests and regenerate types if the local stack is available; otherwise record the blocker without claiming success.
- [x] Run TypeScript checks, review the migration and record deployment dependencies and decisions in PR notes.

Review focus: pending seats count toward admission; expired grace and holdovers still expire; service-role feature checks and tenant membership remain enforced; legacy input is never stored as advanced; existing premium profile values remain valid.

Validation remains blocked: no Supabase CLI, Docker or local configuration. SQL tests are authored but unexecuted; database types were manually synchronized after `pnpm db:types` failed. Static independent review found no defects. Focused entitlement tests: 9/9 passed. Existing baseline typecheck and three unrelated tests remain failing; see PR notes.
