# Phase 2: entitlements, Paddle and list prices

Goal: one five-plan vocabulary and entitlement matrix, with legacy billing input normalized to Business without invalidating existing signatures.

Approach: reuse the shared entitlement module for canonical plan normalization across Node, browser and Edge code. Keep server-selected Paddle prices authoritative; add separate RSD display helpers. Preserve webhook authentication and checkout authorization.

- [x] Add regression tests for five-plan entitlements, seat limits, normalization, display prices, environment aliases and signed legacy paid access; observe failures.
- [x] Update the shared plan vocabulary, matrix, billing projections, schemas and seat-limit callers.
- [x] Update price resolution, four paid tiers, catalog, checkout, plan changes, webhook ranking and paid-access signatures.
- [x] Update affected fixtures, env documentation and active product references; preserve historical migrations.
- [x] Resolve existing baseline failures required for green checks, run lint/typecheck/test/build, and obtain independent review.

Review focus: unknown input must not grant access; duplicate price aliases for one plan are valid but cross-plan duplicates fail; verify original signed legacy data before normalization; Team/Business cannot receive new trials; display list prices never enter payment requests.

The original matrix's change column was requested from the user. Explicit phase 1/2 requirements govern known changes; existing behavior is retained where no change is specified.

Validation: lint/typecheck/test/build passed; 446 tests across 85 files. Independent review found no blockers; legacy signed-access restoration regression added. No live Paddle or local SQL verification was possible. Missing source matrix remains explicitly recorded in docs/canonical-billing-pr.md.
