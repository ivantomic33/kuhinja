# Phase 2: canonical plans, entitlements and Paddle prices

The application now uses free/starter/pro/team/business throughout billing. Legacy `advanced` inputs normalize to Business at checkout, entitlement responses, subscription management and Paddle price/signature boundaries. New application writes and signed paid-access metadata use canonical names.

## Resulting behavior

- One entitlement matrix supplies member limits 1/3/10/15/25, Starter+ allergens, Pro+ POS import/accounting norms, and unlimited locations only for Business. `TEAM_MAX_MEMBERS` and `BUSINESS_MAX_MEMBERS` are 15 and 25.
- Four paid tiers appear in billing/pricing and plan management. Business prefers its new environment price IDs and falls back to legacy aliases. Existing subscriptions remain recognized even when new and legacy IDs are different. Duplicate aliases for the same plan are accepted; a price shared by different plans is rejected.
- Existing paid-access HMACs are verified against the original plan spelling before normalization. New signatures contain canonical names. Regression coverage includes restoring an originally signed legacy Business annual price without a new charge.
- New trial prices are available only for Starter and Pro. The server still chooses every charged Paddle price; client price IDs are rejected.
- `list-prices.ts` contains display-only prices; it is not used to construct payment requests. Annual list prices are ten monthly payments; monthly equivalents round the annual price divided by twelve.

| Plan | Monthly RSD | Annual RSD | Annual monthly equivalent |
| --- | ---: | ---: | ---: |
| Starter | 990 | 9.900 | 825 |
| Pro | 1.990 | 19.900 | 1.658 |
| Team | 3.990 | 39.900 | 3.325 |
| Business | 5.990 | 59.900 | 4.992 |

## Decisions and limits

The source document containing the matrix's “Promena” column was not present in the workspace and was requested in the conversation. Explicit phase 1/2 requirements are implemented; unspecified rights retain their existing behavior. In particular, no additional feature thresholds were inferred from absent source text. Comparison-table integration belongs to phase 7.

The phase 1 SQL migration and validation dependencies remain relevant: apply the new plan migration with this application version, and run the SQL test suite locally before deployment. This environment still has no Supabase CLI/Docker stack. Database types were manually synchronized in phase 1, not regenerated from a running database.

The legacy-name audit leaves runtime references only in the input normalizer and environment alias resolution; `.env.example` retains the required aliases. Other matches are migration history, regression tests, normalization documentation, and the unrelated English phrase “advanced controls” in a historical redesign plan. Old migrations were not rewritten.

## Validation

- New normalization/matrix/signature tests were observed failing before implementation.
- `pnpm lint`: passed, two pre-existing unused-import/variable warnings remain.
- `pnpm typecheck`: passed.
- `pnpm test`: 85 files, 446 tests passed.
- `pnpm build`: passed. Existing Sentry/OpenTelemetry dynamic-dependency warnings remain.
- Independent static review found no blocking defects. Its suggested legacy restoration regression test was added and passes.
- No live Paddle checkout, webhook delivery or database test was run. No Paddle products, prices or subscriptions were modified.

To satisfy the green baseline, also fixed the existing missing recipe-description fixture, classified `/privacy` and `/terms` as public legal pages, and restored the documented localhost SEO fallback with corresponding assertions. These changes are separate from entitlement behavior.

## Paddle setup handoff for Ivan / phase 13

Create or confirm four products with regular monthly/yearly RSD prices using the table above. Populate `PADDLE_PRICE_{STARTER,PRO,TEAM,BUSINESS}_{MONTHLY,YEARLY}_ID` with the resulting IDs; existing public Pro aliases remain supported. Keep `PADDLE_PRICE_ADVANCED_*` values for existing Business subscriptions. Do not migrate or archive those existing prices as part of this code change.

If offering trials, configure the optional Starter/Pro trial IDs only: 14 days, payment method required, same product, tax mode, currency and recurring amount as the regular price. Team/Business trial IDs are not used. Confirm the sandbox checkout, upgrade/downgrade, legacy restoration and webhook paths before production. Detailed dashboard steps and final operational sign-off belong in phase 13.
