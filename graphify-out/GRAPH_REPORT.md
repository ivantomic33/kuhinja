# Graph Report - webforum  (2026-12-03)

## Corpus Check
- Large corpus: 828 files · ~441,930 words. Semantic extraction will be expensive (many Claude tokens). Consider running on a subfolder.

## Summary
- 5672 nodes · 17635 edges · 186 communities (160 shown, 26 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 63 edges (avg confidence: 0.85)
- Token cost: 80,120 input · 0 output

## Community Hubs (Navigation)
- Schedule & Public Shifts
- Premium Pages & Shift UI
- Admin Audit Log Schema
- Billing Entitlements & Suspensions
- Marketing Landing Pages
- Auth Forms & Security
- Plans & Account Billing Pages
- Legal Pages & FAQ Content
- Route Error Boundaries
- Dashboard Skeletons & Cards
- Create Recipe & Offline Drafts
- Admin Account Actions
- Admin Layout & Legal Consent
- Pricing Plans & Compare
- Recipe Detail & Food Cost
- Dashboard Widgets & Alerts
- Daily Brief
- App Pages & Supabase Client
- POS Import
- Recipes Workspace
- Team & Workspace Members
- Dashboard Client
- Optimistic Locking Schema
- API Routes (Reviews, POs)
- Admin Panel Pages
- Batch Scaler & Recipe Calc
- Offline Sync & PWA
- Create Ingredient Sheet
- Stock Workspace
- Admin Accounts Insight
- Checklist Runs Schema
- Plan Limits & Recipe Indexes
- Schedule Indexes
- Admin Invites & Middleware
- Paddle Subscription Sync
- Legal Consents Schema
- Schedule Tables Schema
- Admin Ops & Support Bulk
- Billing Locks & Account Deletion
- Versioned Updates & Paddle Failures
- Settings Pages
- Plan Create Actions
- App Shell & Navigation
- Support Ticket Desk
- Purchase Orders & Stock Schema
- Workflows
- Shift
- Schemas
- Migrations
- Migrations (49)
- Migrations (50)
- Supabase
- Security Review
- Admin
- Migrations (54)
- Admin (55)
- Scripts
- Offline
- Stock
- Recipes
- Auth
- Purchase Orders
- Reviews
- Normativi
- App
- Billing
- Billing (66)
-  Shared
- Migrations (68)
- Admin (69)
- Email
- Exports
- Layout
- Supabase (73)
- Allergens
- Package
- Delete
- Normativi (77)
- Ui
- Admin (79)
- Supabase (80)
- Waste
- Migrations (82)
- Tutorial
- Waste (84)
- Billing (85)
- Pos Import
- Waste (87)
- Trebovanje
- Admin (89)
- Package (90)
- Migrations (91)
- Allergens (92)
- Paddle
- Ui (94)
- Reviews (95)
- Schemas (96)
- Stock (97)
- Trebovanje (98)
- Migrations (99)
- Stock (100)
- Migrations (101)
- Admin (102)
- Normativi (103)
- Marketing
- Admin (105)
- Billing (106)
- Stock (107)
- Admin (108)
- Ui (109)
- Scripts (110)
- Tsconfig
- Ingredients
- I18N
- Support
- Purchase Orders (115)
- Pos Import (116)
- Reviews (117)
- Supabase (118)
- Admin (119)
- Support (120)
- Offline (121)
- Pos Import (122)
- Schedule
- Package (124)
- Migrations (125)
- Pdf
- Security
- Ingredients (128)
- Supabase (129)
- Scripts (130)
- Supabase (131)
- Security (132)
- Pos Import (133)
- Pos Import (134)
- Alerts
- Offline (136)
- Pos Import (137)
- Public
- Migrations (139)
- Migrations (140)
- Supabase (141)
- Reviews (142)
- App (143)
- Marketing (144)
- Waste (145)
- Pwa
- Migrations (147)
- Supabase (148)
- Support (149)
- Migrations (150)
- Eslint.Config
- Migrations (152)
- Layout (153)
- Realtime
- Shift (155)
- Config
- Config (158)
- Package (159)
- Reviews (160)
- Migrations (161)
- Migrations (162)
- Migrations (163)
- Postcss.Config
- Serwist.D

## God Nodes (most connected - your core abstractions)
1. `cn()` - 254 edges
2. `react` - 212 edges
3. `next` - 196 edges
4. `sr` - 179 edges
5. `PrimaryButton()` - 146 edges
6. `lucide-react` - 128 edges
7. `actionError()` - 111 edges
8. `actionData()` - 111 edges
9. `parseActionInput()` - 104 edges
10. `createClient` - 101 edges

## Surprising Connections (you probably didn't know these)
- `Security checklist` --semantically_similar_to--> `Security review 2026-12-03`  [INFERRED] [semantically similar]
  .xgrok/SECURITY.md → SECURITY_REVIEW.md
- `Error()` --calls--> `RouteError()`  [EXTRACTED]
  app/(app)/normativi/error.tsx → components/ui/RouteError.tsx
- `NormativiLoading()` --calls--> `WorkspaceSkeleton()`  [EXTRACTED]
  app/(app)/normativi/loading.tsx → components/ui/RouteStates.tsx
- `loadRecipes()` --indirect_call--> `toSaleRecipe()`  [INFERRED]
  app/(app)/skladiste/page.tsx → lib/stock/saleFoodCost.ts
- `Error()` --calls--> `RouteError()`  [EXTRACTED]
  app/(app)/trebovanje/error.tsx → components/ui/RouteError.tsx

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Security documentation set** — security_review_security_review, xgrok_security_security_checklist, changelog_security_phase1, supabase_functions_readme_cors [INFERRED 0.75]
- **Calculation precision and validity rules** — lib_calc_readme_waste_effective_price, lib_calc_readme_rounding_policy, lib_calc_readme_unit_families [EXTRACTED 1.00]

## Communities (186 total, 26 thin omitted)

### Community 0 - "Schedule & Public Shifts"
Cohesion: 0.03
Nodes (166): dynamic, metadata, PublicSchedulePage(), MyShiftsEmpty(), assignmentDescription(), CellWarning, EditorPopover(), employeeInitials() (+158 more)

### Community 1 - "Premium Pages & Shift UI"
Cohesion: 0.04
Nodes (102): ManagePremiumPage(), metadata, LockedPreview(), SchedulePage(), SchedulePageProps, NotFound(), ScalerIndex(), NotFound() (+94 more)

### Community 2 - "Admin Audit Log Schema"
Cohesion: 0.02
Nodes (55): admin_audit_log_action_idx, admin_audit_log_actor_idx, admin_audit_log_no_truncate, admin_audit_log_no_update, admin_audit_log_occurred_at_idx, admin_notes_account_idx, billing_archive.legacy_customers, billing_archive.legacy_subscriptions (+47 more)

### Community 3 - "Billing Entitlements & Suspensions"
Cohesion: 0.03
Nodes (46): public.billing_entitlement_row(), public.handle_new_user(), public.is_member(), public.workspace_member_seat_count(), workspace_members_guard_last_owner, public.accept_workspace_invite(), public.lookup_workspace_invite(), public.accept_workspace_invite() (+38 more)

### Community 4 - "Marketing Landing Pages"
Cohesion: 0.05
Nodes (65): FaqPage(), dynamic, KakoPocetiPage(), metadata, pad(), STEP_ICONS, dynamic, MarketingPage() (+57 more)

### Community 5 - "Auth Forms & Security"
Cohesion: 0.06
Nodes (70): metadata, ResetPasswordPage(), AuthDivider(), AuthError(), AuthField(), AuthFieldProps, CaptchaField(), captchaRequired (+62 more)

### Community 6 - "Plans & Account Billing Pages"
Cohesion: 0.05
Nodes (64): AccountPricingPage(), metadata, BillingPage(), AccountPremium(), recommendedPlan(), BillingPortalCard(), CancelSubscription(), PortalButton() (+56 more)

### Community 7 - "Legal Pages & FAQ Content"
Cohesion: 0.04
Nodes (60): categories, dynamic, faqData, metadata, metadata, RefundPolicyPage(), metadata, TermsOfUsePage() (+52 more)

### Community 8 - "Route Error Boundaries"
Cohesion: 0.06
Nodes (45): Error(), Error(), Error(), Error(), Error(), Error(), Error(), Loading() (+37 more)

### Community 9 - "Dashboard Skeletons & Cards"
Cohesion: 0.05
Nodes (56): BillingPlanCard(), DashboardSkeleton(), FirstRunChecklist(), dismiss(), FirstRunChecklistProps, readDismissed(), writeDismissed(), STEP_ICONS (+48 more)

### Community 10 - "Create Recipe & Offline Drafts"
Cohesion: 0.06
Nodes (49): CreatedRecipeSummary, CreateRecipeSheet(), handleClose(), onSubmit(), reset(), CreateRecipeSheetProps, CreateTemplateSheet(), addItem() (+41 more)

### Community 11 - "Admin Account Actions"
Cohesion: 0.09
Nodes (66): AccountActions(), DURATIONS, errorOf(), InlineReasonAction(), submit(), NoteForm(), PLANS, acceptInviteAction() (+58 more)

### Community 12 - "Admin Layout & Legal Consent"
Cohesion: 0.05
Nodes (41): dynamic, metadata, metadata, metadata, metadata, metadata, MarketingLayout(), alt (+33 more)

### Community 13 - "Pricing Plans & Compare"
Cohesion: 0.06
Nodes (54): ctaHref(), ctaLabel(), ListPricePlans(), COMPARE_PLANS, COMPARE_TABLE_GROUPS, LABELS, PlanCompare(), PremiumOffer() (+46 more)

### Community 14 - "Recipe Detail & Food Cost"
Cohesion: 0.06
Nodes (58): CookRecipePage(), RecipeFoodCostPage(), RecipeItemRow, RecipePageProps, RecipePriceHistory(), toCalcUnit(), LoadState, OfflineRecipeClient() (+50 more)

### Community 15 - "Dashboard Widgets & Alerts"
Cohesion: 0.06
Nodes (58): applyPreset(), RecipePreview, buildWidgetRow(), FoodCostWidgetRow, sortOverTargetRows(), buildPriceSuggestion(), ceilMoney(), CostShareIngredient (+50 more)

### Community 16 - "Daily Brief"
Cohesion: 0.06
Nodes (56): Block(), BriefBody(), BriefFallback(), DailyBrief(), dayLabel(), Props, SalesBlock(), Shell() (+48 more)

### Community 17 - "App Pages & Supabase Client"
Cohesion: 0.09
Nodes (48): DashboardPage(), IngredientsPage(), NormativiPage(), WastePage(), CookRecipesPage(), loadFirstVenue(), RecipesPage(), VenueTargetRow (+40 more)

### Community 18 - "POS Import"
Cohesion: 0.06
Nodes (53): loadRecipes(), loadStock(), PosImportPage(), UvozProps, UvozTabs(), VenueRow, PosImportAside(), PosImportAsideProps (+45 more)

### Community 19 - "Recipes Workspace"
Cohesion: 0.07
Nodes (50): AttentionRow, attentionRow(), RecipeFoodCostDialog(), emptyPage(), formatDateSr(), RecipeFoodCostCell, RecipeListItem, RecipesWorkspace() (+42 more)

### Community 20 - "Team & Workspace Members"
Cohesion: 0.07
Nodes (51): TeamSettingsPage(), initials(), ROLE_LABEL, TeamInviteRow, TeamMemberRow, TeamSettingsClient(), ALL_ACTIONS, can() (+43 more)

### Community 21 - "Dashboard Client"
Cohesion: 0.08
Nodes (57): ActionTile(), AttentionList(), attentionRows(), AttentionWithRecipes(), AvgPortionKpi(), axisMoney(), Card(), CardEmpty() (+49 more)

### Community 22 - "Optimistic Locking Schema"
Cohesion: 0.05
Nodes (34): ingredients_bump_version, public.bump_row_version(), recipes_bump_version, public.get_entitlements(), public.ingredient_allergens, public.set_ingredient_allergens(), public.published_recipe_allergens(), public.check_food_cost_alert() (+26 more)

### Community 23 - "API Routes (Reviews, POs)"
Cohesion: 0.09
Nodes (53): dynamic, GET(), runtime, PATCH(), newDraft(), confirmRemove(), makeOrders(), getRecipeAllergenMatrix() (+45 more)

### Community 24 - "Admin Panel Pages"
Cohesion: 0.11
Nodes (43): AdminAdminsPage(), AdminAuditPage(), AdminCampaignsPage(), maxDuration, AdminBannersPage(), AdminMaintenancePage(), AdminAccessPage(), AdminTicketsPage() (+35 more)

### Community 25 - "Batch Scaler & Recipe Calc"
Cohesion: 0.06
Nodes (45): BatchScaler(), formatFactor(), CookRecipeDetail(), quantityLabel(), SCALER_UNITS, buildShoppingList(), calculateBatchScale(), calculateOvenCapacity() (+37 more)

### Community 26 - "Offline Sync & PWA"
Cohesion: 0.08
Nodes (46): metadata, OfflineFallbackPage(), refresh(), OfflineSync(), ChecklistSyncOp, Client, ensureRun(), flushChecklistSyncQueue() (+38 more)

### Community 27 - "Create Ingredient Sheet"
Cohesion: 0.07
Nodes (41): CreateIngredientSheet(), focusField(), handleClose(), onSubmit(), reset(), touch(), CreateIngredientSheetProps, IngredientPricePreview() (+33 more)

### Community 28 - "Stock Workspace"
Cohesion: 0.07
Nodes (42): alertRank, ModalKind, SaleModal, shiftEta(), shiftFormat, StatusBadge(), stockBarTone(), stockFilterStatus() (+34 more)

### Community 29 - "Admin Accounts Insight"
Cohesion: 0.06
Nodes (48): AccountInsight(), AdminAccountsPage(), Drawer(), hrefWith(), LoginHistory(), PaddleLink(), pick(), PLAN_FILTERS (+40 more)

### Community 30 - "Checklist Runs Schema"
Cohesion: 0.06
Nodes (37): checklist_runs_one_active_per_user_template, checklist_runs_set_updated_at, checklist_runs_template_id_idx, checklist_runs_user_id_idx, checklist_runs_venue_id_idx, checklist_templates_enforce_free_limit, public.checklist_runs, public.enforce_free_limit() (+29 more)

### Community 31 - "Plan Limits & Recipe Indexes"
Cohesion: 0.05
Nodes (48): checklist_templates_enforce_free_limit, idx_ingredients_venue_id_updated_at, idx_recipes_name_trgm, idx_recipes_venue_id_name, idx_recipes_venue_id_portions, idx_recipes_venue_id_selling_price, idx_recipes_venue_id_updated_at, ingredient_price_history_enforce_plan (+40 more)

### Community 32 - "Schedule Indexes"
Cohesion: 0.06
Nodes (47): idx_schedule_assignments_location_id_employee_id, idx_schedule_copy_undos_location_id, idx_schedule_employees_location_id, idx_schedule_employees_user_id, idx_schedule_notifications_employee_id, idx_schedule_publications_location_id_published_at, idx_schedule_publications_published_by, idx_schedule_requests_decided_by (+39 more)

### Community 33 - "Admin Invites & Middleware"
Cohesion: 0.08
Nodes (38): AdminInvitePage(), AcceptInvite(), ADMIN_INVITE_PATH, isAdminInviteToken(), AUTH_ENTRY_ROUTES, authRoutesMissingRobotsRule(), classifyRoute(), EXACT_ROUTES (+30 more)

### Community 34 - "Paddle Subscription Sync"
Cohesion: 0.11
Nodes (37): applyPaddleSubscriptionEvent(), ApplyResult, buildPaddleSubscriptionPayload(), holdoverRank(), isPaidEntitledSnapshot(), isSuccessfulApply(), PaddleSubscriptionSnapshot, reconcileEventId() (+29 more)

### Community 35 - "Legal Consents Schema"
Cohesion: 0.06
Nodes (41): legal_consents_user_document_accepted_idx, legal_consents_user_id_idx, on_auth_user_legal_consents, public.legal_consents, public.record_signup_legal_consents(), public.pilot_access, public.subscriptions, subscriptions_set_updated_at (+33 more)

### Community 36 - "Schedule Tables Schema"
Cohesion: 0.06
Nodes (36): idx_schedule_copy_undos_location_id, idx_schedule_notifications_employee_id, idx_schedule_assignments_location_id_employee_id, idx_schedule_publications_location_id_published_at, idx_schedule_publications_published_by, idx_schedule_requests_decided_by, idx_schedule_requests_location_id_employee_id, idx_schedule_requests_location_id_with_employee_id (+28 more)

### Community 37 - "Admin Ops & Support Bulk"
Cohesion: 0.08
Nodes (41): BULK_FORM_ID, BulkBar(), clearSelection(), submit(), errorOf(), exportData(), Mode, PurgeUnconfirmed() (+33 more)

### Community 38 - "Billing Locks & Account Deletion"
Cohesion: 0.06
Nodes (27): public.authorize_billing_account_deletion(), public.billing_entitlement_row(), public.delete_billing_account(), public.paddle_checkout_authorizations, public.paddle_events, public.paddle_released_customers, admin_alert_log_pending_idx, login_events_admin_new_ip_idx (+19 more)

### Community 39 - "Versioned Updates & Paddle Failures"
Cohesion: 0.09
Nodes (32): requestSchema, errorOf(), PaddleFailureActions(), dismiss(), retry(), rpc(), adminRpcError(), MESSAGES (+24 more)

### Community 40 - "Settings Pages"
Cohesion: 0.09
Nodes (31): SettingsLayout(), MyAccountPage(), SettingsDangerPage(), SettingsIndexPage(), formatPct(), SettingsRestoranPage(), MarketingConsentSwitch(), toggle() (+23 more)

### Community 41 - "Plan Create Actions"
Cohesion: 0.10
Nodes (38): CreatedIngredient, CreatedRecipe, CreatedTemplate, createIngredientAction(), createPriceHistoryAction(), createRecipeAction(), createTemplateAction(), mapInsertError() (+30 more)

### Community 42 - "App Shell & Navigation"
Cohesion: 0.16
Nodes (33): AppShellProps, BottomNav(), buildCommands(), Command, OPEN_COMMAND_PALETTE_EVENT, openCommandPalette(), MobileTopBar(), activeNavKey() (+25 more)

### Community 43 - "Support Ticket Desk"
Cohesion: 0.09
Nodes (37): groupMessages(), initials(), Props, senderLabel(), SenderLink(), StatusPill(), TAG_LABEL, TicketDesk() (+29 more)

### Community 44 - "Purchase Orders & Stock Schema"
Cohesion: 0.07
Nodes (20): public.get_entitlements(), public.get_entitlements(), public.check_low_stock_alert(), public.add_waste_correction(), public.add_waste_entry(), public.get_entitlements(), public.waste_report(), public.waste_report_summary() (+12 more)

### Community 45 - "Workflows"
Cohesion: 0.06
Nodes (42): name, permissions, runs-on, steps, name, runs-on, steps, NEXT_PUBLIC_SITE_URL (+34 more)

### Community 46 - "Shift"
Cohesion: 0.09
Nodes (34): ShiftIndex(), ShiftChecklistPage(), ShiftPageProps, ShiftShortage, loadMyRun(), loadTablaToday(), TablaRun, TablaToday (+26 more)

### Community 47 - "Schemas"
Cohesion: 0.05
Nodes (40): Patches, Rows, VersionedIngredient, VersionedRecipe, checklistItemSchema, ChecklistRunInsertInput, checklistRunInsertSchema, ChecklistRunStatusInput (+32 more)

### Community 48 - "Migrations"
Cohesion: 0.06
Nodes (14): profiles_stripe_customer_id_key, public.stripe_webhook_events, public.schedule_rank(), public.admin_actor_name(), profiles_created_at_idx, public.admin_add_note(), public.admin_end_banner(), public.admin_grant_manual() (+6 more)

### Community 49 - "Migrations (49)"
Cohesion: 0.08
Nodes (31): public.enforce_stock_item_limit(), public.stock_levels, public.stock_moves, stock_levels_enforce_free_limit, stock_levels_ingredient_id_idx, stock_levels_set_updated_at, stock_levels_venue_id_idx, stock_moves_created_at_idx (+23 more)

### Community 50 - "Migrations (50)"
Cohesion: 0.07
Nodes (25): account_suspensions_member_ids_gin, account_suspensions_one_active, admin_audit_log_action_idx, admin_audit_log_actor_idx, admin_audit_log_no_truncate, admin_audit_log_no_update, admin_audit_log_occurred_at_idx, admin_banners_live_idx (+17 more)

### Community 51 - "Supabase"
Cohesion: 0.06
Nodes (39): checklist_runs_set_workspace, idx_stock_moves_user_id, idx_stock_moves_venue_id_ingredient_id_created_at, idx_venues_owner_id_created_at, idx_venues_owner_id_updated_at, ingredients_log_price_change, ingredients_set_workspace, pos_imports_applied_sha_uidx (+31 more)

### Community 52 - "Security Review"
Cohesion: 0.06
Nodes (35): AGENTS.md Grok project rules, Changelog, Paddle billing and subscriptions with grace period, Phase 1 security (nonce CSP, route classes), Stock alerts and purchase orders (P8 F4), Accessibility rules (contrast, focus, 44px tap), TreuPlate design guidelines, Responsive navigation (sidebar, bottom bar) (+27 more)

### Community 53 - "Admin"
Cohesion: 0.11
Nodes (32): AdminPanelLayout(), AdminLogo(), AdminBottomNav(), AdminSideNav(), isCurrent(), NavItem, TicketCount(), Countdown() (+24 more)

### Community 54 - "Migrations (54)"
Cohesion: 0.08
Nodes (29): idx_stock_moves_user_id, idx_stock_moves_venue_id_ingredient_id_created_at, stock_moves_workspace_id_idx, pos_imports_applied_sha_uidx, pos_imports_set_workspace, pos_imports_venue_created_idx, pos_imports_workspace_created_idx, pos_item_mappings_recipe_id_idx (+21 more)

### Community 55 - "Admin (55)"
Cohesion: 0.11
Nodes (33): AdminSystemPage(), BUCKET_LABEL, dynamic, Kv(), LEVEL_BADGE, Status(), dynamic, GET (+25 more)

### Community 56 - "Scripts"
Cohesion: 0.07
Nodes (28): brandMark, accent, arcPoints(), assertSingleVersion(), background, chunk(), configPath, crc32() (+20 more)

### Community 57 - "Offline"
Cohesion: 0.16
Nodes (35): fingerprint(), OfflineCacheSeederProps, ensureOfflinePool(), CachedTemplate, CachedTemplateSummary, enforceUserKeyLimit(), getCachedChecklistTemplate(), getCachedIngredients() (+27 more)

### Community 58 - "Stock"
Cohesion: 0.09
Nodes (32): WriteOffModal, REASONS, WriteOffModal(), handleSave(), WriteOffModalProps, hasMinPlan(), aggregatePortionsByRecipe(), PosImportDishCost (+24 more)

### Community 59 - "Recipes"
Cohesion: 0.09
Nodes (35): getRecipeFoodCost(), clampPageIndex(), clampRecipePageSize(), DEFAULT_SORT, escapeIlikePattern(), isRecipeListSortColumn(), NormalizedRecipeListParams, normalizeRecipeListParams() (+27 more)

### Community 60 - "Auth"
Cohesion: 0.09
Nodes (27): LegalConsentPage(), metadata, queueAccountDeletionNotice(), DeleteAccountBody, DeleteAccountButton(), confirmDelete(), LegalConsentFields(), Props (+19 more)

### Community 61 - "Purchase Orders"
Cohesion: 0.09
Nodes (32): DetailItem, PurchaseOrderDetailClient(), copyText(), receive(), send(), markPurchaseOrderCopied(), orderIdOnlySchema, receivePurchaseOrder() (+24 more)

### Community 62 - "Reviews"
Cohesion: 0.11
Nodes (31): dynamic, GET, handle(), headers, maxDuration, POST, runtime, dynamic (+23 more)

### Community 63 - "Normativi"
Cohesion: 0.10
Nodes (29): dynamic, GET(), parseIncludeSales(), parseRecipeIds(), runtime, portionCost(), loadNormativiBundle(), loadNormativiRecipes() (+21 more)

### Community 64 - "App"
Cohesion: 0.08
Nodes (23): inter, metadata, RootLayout(), siteUrl, softwareSchema, viewport, robots(), WebVitals() (+15 more)

### Community 65 - "Billing"
Cohesion: 0.09
Nodes (30): Entitlements, features, featureSchema, Limit, limitSchema, nullableLimit, getMemberLimitForPlan(), MEMBER_LIMITS (+22 more)

### Community 66 - "Billing (66)"
Cohesion: 0.14
Nodes (24): createCheckoutSession(), CheckoutPage(), metadata, requireCheckoutUser(), CheckoutButton(), handleClick(), CheckoutButtonProps, PaddleCheckout() (+16 more)

### Community 67 - " Shared"
Cohesion: 0.08
Nodes (18): confirmationSchema, sessionSchema, bodySchema, bodySchema, emailField, BillingBusyError, LockClient, LockParams (+10 more)

### Community 68 - "Migrations (68)"
Cohesion: 0.14
Nodes (32): checklist_templates_set_updated_at, checklist_templates_venue_id_idx, ingredient_price_history_ingredient_id_idx, ingredient_price_history_recorded_at_idx, ingredients_enforce_free_limit, ingredients_log_price_change, ingredients_set_updated_at, ingredients_venue_id_idx (+24 more)

### Community 69 - "Admin (69)"
Cohesion: 0.12
Nodes (25): dynamic, GET(), dynamic, GET(), notFound(), PLAN_FILTERS, single(), SOURCE_FILTERS (+17 more)

### Community 70 - "Email"
Cohesion: 0.12
Nodes (22): dynamic, GET(), invalid(), page(), POST(), runtime, RFC-8058, userFrom() (+14 more)

### Community 71 - "Exports"
Cohesion: 0.09
Nodes (26): dynamic, runtime, ExportFile, exportKitchenData(), isCalcUnit(), mapRecipeRow(), MIME_TYPES, RecipeSourceRow (+18 more)

### Community 72 - "Layout"
Cohesion: 0.10
Nodes (25): AppLayout(), metadata, AppBanners(), AppShell(), ProtectedAppShell(), initialsFrom(), OfflineRoleGuard(), SHELL_ROLE_KEY (+17 more)

### Community 73 - "Supabase (73)"
Cohesion: 0.08
Nodes (32): alerts_active_kind_subject_uidx, alerts_workspace_created_at_idx, alerts_workspace_unread_idx, idx_stock_levels_venue_id_updated_at, normalize_subscription_plan_input, public.alerts, public.apply_pos_import(), public.billing_entitlement_row() (+24 more)

### Community 74 - "Allergens"
Cohesion: 0.13
Nodes (23): AllergenNotice(), AllergenUpgradePlaceholder(), IngredientAllergenEditor(), PresenceMap, fetchMatrix(), RecipeAllergenMatrix(), ALLERGEN_CATALOG, AllergenCatalogEntry (+15 more)

### Community 75 - "Package"
Cohesion: 0.09
Nodes (30): config(), devDependencies, eslint@^9.28.0, eslint-config-next@^15.5.29, @eslint/eslintrc@^3.3.1, @next/bundle-analyzer@^16.4.6, secretlint@^14.1.0, @secretlint/secretlint-rule-pattern@^13.1.0 (+22 more)

### Community 76 - "Delete"
Cohesion: 0.13
Nodes (23): confirmation, failure(), POST(), runtime, sessionClaims, verifiedTokenSessionId(), cancellationSchema, POST() (+15 more)

### Community 77 - "Normativi (77)"
Cohesion: 0.10
Nodes (26): GET(), buildNormLine(), buildNormRecipe(), displayUnit(), formatMoneyRsd(), formatNormNumber(), grossFromNet(), NormIngredientInput (+18 more)

### Community 78 - "Ui"
Cohesion: 0.13
Nodes (26): Combobox(), choose(), handleKeyDown(), hide(), move(), show(), ComboboxOption, ComboboxProps (+18 more)

### Community 79 - "Admin (79)"
Cohesion: 0.17
Nodes (24): PaddleFailuresCard(), When(), ManualPlanForm(), BannerEditor(), end(), BannerRow, Kind, KIND_ICON (+16 more)

### Community 80 - "Supabase (80)"
Cohesion: 0.08
Nodes (26): BatchScalerPage(), parseBaseTimeMinutes(), parseIngredientMeta(), ScalerPageProps, toScalerUnit(), BatchScalerIngredient, defaultPackageSize(), ScalerUnit (+18 more)

### Community 81 - "Waste"
Cohesion: 0.09
Nodes (22): submit(), QUICK_QTY, REASON_LABEL, Subject, WasteEntryForm(), handleClose(), reset(), submit() (+14 more)

### Community 82 - "Migrations (82)"
Cohesion: 0.11
Nodes (16): public.support_ticket_admin_get(), public.support_ticket_admin_list(), public.support_ticket_messages, public.support_ticket_unread_count(), public.support_tickets, support_ticket_messages_thread_idx, support_ticket_messages_unread_idx, support_tickets_recent_idx (+8 more)

### Community 83 - "Tutorial"
Cohesion: 0.13
Nodes (21): metadata, TutorialPage(), NavKey, NavRoute, navRoute(), fold(), readProgress(), TutorialGuide() (+13 more)

### Community 84 - "Waste (84)"
Cohesion: 0.11
Nodes (20): ExportButtons(), download(), onExport(), ExportError, FORMAT_LABELS, PartitionBar(), PartitionBarProps, PartitionSegment (+12 more)

### Community 85 - "Billing (85)"
Cohesion: 0.16
Nodes (22): IntervalResolver, PAID_PLAN_KEYS, BillingCatalog, CatalogPrice, emptyCatalog(), getBillingCatalog, changePaddlePlan(), entitlementPlanId() (+14 more)

### Community 86 - "Pos Import"
Cohesion: 0.09
Nodes (24): dynamic, jsonError(), POST(), runtime, isParsePosFileError(), POS_IMPORT_MAX_BYTES, ApplyPosImportInput, applyPosImportLineSchema (+16 more)

### Community 87 - "Waste (87)"
Cohesion: 0.18
Nodes (19): dynamic, featureForFormat(), GET(), runtime, buildWasteCsv(), escapeCsv(), HEADERS, WasteExportRow (+11 more)

### Community 88 - "Trebovanje"
Cohesion: 0.14
Nodes (19): Error(), DAYS, formatSent(), STATUS_TONE, trebovanjeSr, asNeededBy(), asStatus(), ChefTrebovanjeData (+11 more)

### Community 89 - "Admin (89)"
Cohesion: 0.13
Nodes (20): ensureVenueForUser(), GET(), MaintenancePage(), metadata, AppBanner, FAILED_GATE, getRequestGate, isSafeInternalLink() (+12 more)

### Community 90 - "Package (90)"
Cohesion: 0.08
Nodes (26): dependencies, framer-motion@^12.15.0, idb-keyval@^6.3.0, lucide-react@^0.511.0, next@^15.5.29, @number-flow/react@^0.6.2, @paddle/paddle-js@^1.6.6, @paddle/paddle-node-sdk@^3.12.0 (+18 more)

### Community 91 - "Migrations (91)"
Cohesion: 0.11
Nodes (16): public.schedule_scope(), public.is_venue_owner(), public.public_schedule_shares, public.schedule_public(), public.public_schedule_shares, public.schedule_preview(), public.schedule_public(), idx_schedule_share_links_location_id (+8 more)

### Community 92 - "Allergens (92)"
Cohesion: 0.11
Nodes (22): dynamic, GET(), parseRecipesParam(), runtime, onSave(), getIngredientAllergens(), IngredientAllergenItem, mapRpcError() (+14 more)

### Community 93 - "Paddle"
Cohesion: 0.13
Nodes (20): POST(), runtime, clearFailure(), envelope, FailureInfo, lifecycleEvents, LooseRpc, looseRpc() (+12 more)

### Community 94 - "Ui (94)"
Cohesion: 0.19
Nodes (15): IngredientsLoading(), WasteLoading(), PurchaseOrdersLoading(), ScheduleLoading(), WeekToolbarSkeleton(), RecipesLoading(), StockLoading(), TrebovanjeLoading() (+7 more)

### Community 95 - "Reviews (95)"
Cohesion: 0.15
Nodes (22): first(), metadata, ReviewsPage(), SearchParams, ConnectCard(), ConnectionBar(), dateFmt, Filter (+14 more)

### Community 96 - "Schemas (96)"
Cohesion: 0.12
Nodes (23): saveShiftTimes(), requireFeature(), loadScheduleReport(), mapScheduleRpcError(), ScheduleMutationData, ScheduleReportData, updateSchedule(), updateShiftTimes() (+15 more)

### Community 97 - "Stock (97)"
Cohesion: 0.14
Nodes (21): HistorySheet(), HistorySheetProps, typeLabel(), typeVariant(), StockMinimum(), save(), HistorySheet, fetchStockMoves() (+13 more)

### Community 98 - "Trebovanje (98)"
Cohesion: 0.12
Nodes (22): applyEditedQuantities(), ceilToPack(), computeOrderQty(), mergeOrderCandidates(), OrderLineDraft, parGap(), roundQty2(), roundQty3() (+14 more)

### Community 99 - "Migrations (99)"
Cohesion: 0.15
Nodes (22): alerts_active_kind_subject_uidx, alerts_workspace_created_at_idx, alerts_workspace_unread_idx, digest_runs_workspace_id_idx, public.alerts, public.digest_runs, public.recipe_cost_snapshot, recipe_cost_snapshot_recipe_id_uidx (+14 more)

### Community 100 - "Stock (100)"
Cohesion: 0.16
Nodes (20): emptyRecipes, saleDateFormatter, SaleModal(), closeResult(), commit(), handleUndo(), SaleModalProps, SalePreview (+12 more)

### Community 101 - "Migrations (101)"
Cohesion: 0.19
Nodes (22): public.schedule_assignments, public.schedule_command(), public.schedule_copy_undos, public.schedule_employees, public.schedule_load(), public.schedule_locations, public.schedule_notifications, public.schedule_preview() (+14 more)

### Community 102 - "Admin (102)"
Cohesion: 0.22
Nodes (20): AdminOverviewPage(), Chart(), Lamp(), AdminPlansPage(), amountOf(), DigestBars(), actionIcon(), fmt() (+12 more)

### Community 103 - "Normativi (103)"
Cohesion: 0.12
Nodes (13): defaultSelection(), formatPeriod(), isoValid(), monthGenitive(), MONTHS_GEN, NormativiWorkspace(), NormativiWorkspaceProps, SelectState (+5 more)

### Community 104 - "Marketing"
Cohesion: 0.15
Nodes (16): HeroRotatingWord(), LandingHero(), titleLead, titleWords, HOLD_MS, LivePortionTicket(), money, EXAMPLE (+8 more)

### Community 105 - "Admin (105)"
Cohesion: 0.19
Nodes (17): AdminMfaPage(), MfaSetup(), startEnroll(), verify(), Mode, Runner, StepUpContext, StepUpProvider() (+9 more)

### Community 106 - "Billing (106)"
Cohesion: 0.15
Nodes (18): errorSchema, Props, resultSchema, ActionFeedback(), BillingAction, cancellationResult, changeResult, Feedback (+10 more)

### Community 107 - "Stock (107)"
Cohesion: 0.13
Nodes (15): hasInvalidPrice(), newKey(), RestockModal(), addRow(), handleSave(), RestockModalProps, RowDraft, RestockModal (+7 more)

### Community 108 - "Admin (108)"
Cohesion: 0.22
Nodes (17): AdminStatsPage(), COLORS, Kpi(), LoginChart(), monthLabel(), MonthlyChart(), MONTHS, Row() (+9 more)

### Community 109 - "Ui (109)"
Cohesion: 0.17
Nodes (19): save(), addMonths(), Calendar(), go(), handleKeyDown(), CalendarProps, DatePickerProps, formatDateSr() (+11 more)

### Community 110 - "Scripts (110)"
Cohesion: 0.12
Nodes (11): bin, staged, dir, urls, dir, files, lines, next (+3 more)

### Community 111 - "Tsconfig"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 112 - "Ingredients"
Cohesion: 0.20
Nodes (16): dynamic, json(), POST(), runtime, EXCEL_IMPORT_MAX_BYTES, ImportPlan, applyImportPlan(), err() (+8 more)

### Community 113 - "I18N"
Cohesion: 0.15
Nodes (11): Error(), NormativiLoading(), InventoryModal(), handleSave(), InventoryModalProps, InventoryModal, dailyBriefCopy, normativiSr (+3 more)

### Community 114 - "Support"
Cohesion: 0.19
Nodes (15): SupportPage(), findTicket(), loadSupportMessages(), loadSupportTickets(), pageNumber(), readSupportSearch(), Search, Supabase (+7 more)

### Community 115 - "Purchase Orders (115)"
Cohesion: 0.23
Nodes (15): emailProviderConfigured(), PurchaseOrderDetailPage(), Props, PurchaseOrdersPage(), LockGhostTable(), hasWorkspaceFeature(), poPageSr, asPoStatus() (+7 more)

### Community 116 - "Pos Import (116)"
Cohesion: 0.21
Nodes (16): RFC-4180, detectDelimiter(), firstLogicalLine(), parseCsv(), parseCsvRows(), stripBom(), detectDateFromFileName(), validateYmd() (+8 more)

### Community 117 - "Reviews (117)"
Cohesion: 0.18
Nodes (16): ApiLocation, clip(), GOOGLE_REVIEWS_SCOPE, isLocationName(), isoOrNull(), locationOptions(), NEGATIVE_MAX_RATING, normalizeReview() (+8 more)

### Community 118 - "Supabase (118)"
Cohesion: 0.11
Nodes (19): checklist_runs_set_updated_at, checklist_templates_set_updated_at, checklist_templates_set_workspace, checklist_templates_venue_id_idx, checklist_templates_workspace_id_idx, checklist_templates_workspace_id_name_idx, idx_checklist_templates_venue_id_updated_at, ingredients_set_updated_at (+11 more)

### Community 119 - "Admin (119)"
Cohesion: 0.23
Nodes (13): AdminSearch(), close(), go(), onKeyDown(), Kbd(), KbdGroup(), EMPTY_SEARCH, paddleDashboardUrl() (+5 more)

### Community 120 - "Support (120)"
Cohesion: 0.20
Nodes (16): MarkRepliesRead(), ReplyTemplate, ResolveTicket(), TicketForm(), submit(), body, createSupportTicket(), isRateLimited() (+8 more)

### Community 121 - "Offline (121)"
Cohesion: 0.14
Nodes (5): WorkspaceBootstrap(), useWorkspaceStore, WorkspaceStoreState, zustand@^5.0.5, zustand

### Community 122 - "Pos Import (122)"
Cohesion: 0.18
Nodes (11): cellToString(), isOleCompoundDocument(), parseXlsx(), PosImportXlsError, assertSafeXlsxArchive(), findEndOfCentralDirectory(), inflateRawAsync, Limits (+3 more)

### Community 123 - "Schedule"
Cohesion: 0.14
Nodes (14): collectKeys(), parsePublicSchedule(), PUBLIC_ASSIGNMENT_KEYS, PUBLIC_EMPLOYEE_KEYS, PUBLIC_SCHEDULE_ROOT_KEYS, PUBLIC_SHARE_FORBIDDEN_KEY_PATTERN, publicAssignmentSchema, publicEmployeeSchema (+6 more)

### Community 124 - "Package (124)"
Cohesion: 0.12
Nodes (16): scripts, build, check:pwa-icons, db:types, dev, fonts:og, lint, lint:secrets (+8 more)

### Community 125 - "Migrations (125)"
Cohesion: 0.17
Nodes (11): idx_checklist_runs_user_id_updated_at, idx_shift_checklist_items_checked_by, idx_shift_checklist_items_run_id, idx_shift_checklist_items_updated_at, public.shift_checklist_items, public.shift_checklist_items_set_updated_at(), shift_checklist_items_touch, idx_checklist_runs_venue_id_updated_at (+3 more)

### Community 126 - "Pdf"
Cohesion: 0.15
Nodes (12): dynamic, GET(), idSchema, runtime, buildAllergenPdf(), drawHeader(), ensurePage(), buildPurchaseOrderPdf() (+4 more)

### Community 127 - "Security"
Cohesion: 0.33
Nodes (10): onRequestError, register(), scrubData(), scrubPath(), scrubSentryEvent(), scrubText(), scrubUrl(), SENSITIVE_HEADERS (+2 more)

### Community 128 - "Ingredients (128)"
Cohesion: 0.18
Nodes (14): detectImportColumns(), EXCEL_IMPORT_MAX_ROWS, ExistingIngredient, HEADER_ALIASES, ImportColumns, ImportPreviewRow, ImportStatus, ImportUnit (+6 more)

### Community 129 - "Supabase (129)"
Cohesion: 0.14
Nodes (13): public.admin_list_admins(), account_suspensions_member_ids_gin, account_suspensions_one_active, admin_invites_one_pending_per_email, app_admins_guard, public.account_suspensions, public.admin_account_status(), public.admin_invites (+5 more)

### Community 130 - "Scripts (130)"
Cohesion: 0.14
Nodes (13): actual, configPath, configVersion, expected, extra, extractVersion(), icons, manifest (+5 more)

### Community 131 - "Supabase (131)"
Cohesion: 0.14
Nodes (15): admin_banners_live_idx, normalize_profile_plan_input, profiles_created_at_idx, profiles_stripe_customer_id_key, public.admin_actor_name(), public.admin_add_note(), public.admin_banner_dismissals, public.admin_banners (+7 more)

### Community 132 - "Security (132)"
Cohesion: 0.27
Nodes (11): ACCEPTED_TYPES, POST(), allowCspLog(), blockedSource(), CSP_REPORT_MAX_BYTES, CspViolation, isRecord(), pageUrl() (+3 more)

### Community 133 - "Pos Import (133)"
Cohesion: 0.23
Nodes (11): Acc, aggregatePosTable(), AggregateResult, roundMoney(), roundQty(), coerceCellDate(), parsePosNumber(), PosColumnMapping (+3 more)

### Community 134 - "Pos Import (134)"
Cohesion: 0.32
Nodes (12): detectColumns(), FIXED_COLUMNS, AMOUNT_ALIASES, DATE_ALIASES, isAmountHeader(), isDateHeader(), isNameHeader(), isQtyHeader() (+4 more)

### Community 135 - "Alerts"
Cohesion: 0.17
Nodes (11): alertIdSchema, MarkAlertReadInput, markAlertReadSchema, TargetFoodCostPct, targetFoodCostPctSchema, updateRecipeFoodCostTargetSchema, updateRecipeSellingPriceNetSchema, DEFAULT_VENUE_FOOD_COST_TARGET (+3 more)

### Community 136 - "Offline (136)"
Cohesion: 0.26
Nodes (12): clearCacheStorage(), clearUserIndexedDb(), deleteDatabase(), USER_IDB_NAMES, clearOfflineCache(), clearOfflineCacheForUser(), OFFLINE_CACHE_DB_NAME, resetOfflineUserIdCache() (+4 more)

### Community 137 - "Pos Import (137)"
Cohesion: 0.23
Nodes (12): BestRecipeMatch, bestRecipeMatch(), bigramCounts(), diceCoefficient(), MATCH_SCORE_HIGH, MATCH_SCORE_MEDIUM, MatchBand, matchBand() (+4 more)

### Community 138 - "Public"
Cohesion: 0.17
Nodes (11): background_color, description, display, icons, lang, name, orientation, scope (+3 more)

### Community 139 - "Migrations (139)"
Cohesion: 0.30
Nodes (10): public.waste_entries, waste_entries_before_insert, waste_entries_client_id_uidx, waste_entries_corrects_entry_uidx, waste_entries_ingredient_id_idx, waste_entries_no_delete, waste_entries_no_update, waste_entries_recipe_id_idx (+2 more)

### Community 140 - "Migrations (140)"
Cohesion: 0.17
Nodes (3): tmp_pos_deductions, tmp_pos_recipe_portions, tmp_pos_sale_lines

### Community 141 - "Supabase (141)"
Cohesion: 0.18
Nodes (12): public.waste_entries, public.waste_entries_reject_mutation(), waste_entries_before_insert, waste_entries_client_id_uidx, waste_entries_corrects_entry_uidx, waste_entries_created_by_idx, waste_entries_ingredient_id_idx, waste_entries_no_delete (+4 more)

### Community 142 - "Reviews (142)"
Cohesion: 0.31
Nodes (9): dynamic, GET(), runtime, buildAuthUrl(), googleOAuthConfig(), newState(), STATE_COOKIE, STATE_COOKIE_PATH (+1 more)

### Community 143 - "App (143)"
Cohesion: 0.24
Nodes (8): PUBLIC_DOCUMENT_PATHS, serwist, WorkerGlobalScope, APP_CACHE_PREFIXES, APP_RUNTIME_CACHE_NAMES, LEGACY_PUBLIC_NAVIGATIONS_CACHE_NAME, serwist@^9.6.0, serwist

### Community 144 - "Marketing (144)"
Cohesion: 0.29
Nodes (8): annualSavings(), PricingTable(), toggleInterval(), LandingCtaLocation, LandingEvents, trackAnalytics(), PlanPrice, PricingPlan

### Community 145 - "Waste (145)"
Cohesion: 0.42
Nodes (9): addWasteCorrection(), addWasteEntry(), listWasteEntries(), loadWasteMonthSummary(), mapCookEntry(), mapEntry(), mapRpcError(), WasteSummary (+1 more)

### Community 146 - "Pwa"
Cohesion: 0.50
Nodes (7): InstallHint(), InstallHintProps, bumpVisitCount(), dismissInstallHint(), getVisitCount(), isInstallHintDismissed(), safeStorage()

### Community 147 - "Migrations (147)"
Cohesion: 0.39
Nodes (7): manual_entitlements_ends_at_idx, manual_entitlements_no_overlap, manual_entitlements_pilot_source_key, manual_entitlements_user_idx, public.active_manual_entitlement(), public.manual_entitlements, public.manual_entitlements_no_overlap()

### Community 148 - "Supabase (148)"
Cohesion: 0.22
Nodes (9): public.mark_purchase_order_sent(), public.purchase_orders, public.receive_purchase_order(), public.revert_purchase_order_sent(), public.stock_requests, purchase_orders_created_by_idx, stock_requests_po_idx, stock_requests_requester_idx (+1 more)

### Community 149 - "Support (149)"
Cohesion: 0.43
Nodes (4): StaffTicketUpdates(), useSupportTicketUpdates(), useSupportUnread(), getSupportUnreadCount()

### Community 150 - "Migrations (150)"
Cohesion: 0.36
Nodes (4): public.stock_requests, stock_requests_po_idx, stock_requests_requester_idx, stock_requests_ws_status_idx

### Community 151 - "Eslint.Config"
Cohesion: 0.29
Nodes (4): compat, __dirname, eslintConfig, __filename

### Community 152 - "Migrations (152)"
Cohesion: 0.33
Nodes (3): public.billing_locks, public.finish_stripe_event(), public.stripe_events

### Community 153 - "Layout (153)"
Cohesion: 0.40
Nodes (4): CommandPalette(), onInputKey(), run(), normalize()

### Community 154 - "Realtime"
Cohesion: 0.33
Nodes (4): Client, registry, subscribeWorkspaceChannel(), Subscription

### Community 155 - "Shift (155)"
Cohesion: 0.60
Nodes (5): getAudioContext(), notifyTimerEnd(), playTimerEndSound(), signalTimerEnd(), vibrateTimerEnd()

### Community 157 - "Config"
Cohesion: 0.50
Nodes (3): APP_DESCRIPTION, APP_NAME, stockAlertsSr

### Community 158 - "Config (158)"
Cohesion: 0.40
Nodes (4): LEGAL_ADDRESS, LEGAL_COMPANY_NAME, LEGAL_EMAIL, LEGAL_LAST_UPDATED

### Community 159 - "Package (159)"
Cohesion: 0.40
Nodes (5): cross-spawn@>=7.0.0 <7.1.0, postcss, rollup@>=3.0.0 <3.30.0, pnpm, overrides

### Community 160 - "Reviews (160)"
Cohesion: 0.83
Nodes (3): decryptToken(), encryptToken(), keyFrom()

## Knowledge Gaps
- **23 isolated node(s):** `RFC-8058`, `RFC-8058`, `RFC-4180`, `Stack (Next.js 15, React 19, Supabase, TanStack Query, Serwist)`, `CI Quality checks workflow` (+18 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1572 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **26 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `Admin Layout & Legal Consent` to `Schedule & Public Shifts`, `Premium Pages & Shift UI`, `Marketing Landing Pages`, `Auth Forms & Security`, `Plans & Account Billing Pages`, `Legal Pages & FAQ Content`, `Route Error Boundaries`, `Dashboard Skeletons & Cards`, `Create Recipe & Offline Drafts`, `Admin Account Actions`, `Pricing Plans & Compare`, `Reviews (142)`, `Recipe Detail & Food Cost`, `Daily Brief`, `App Pages & Supabase Client`, `POS Import`, `Recipes Workspace`, `Team & Workspace Members`, `Dashboard Client`, `Support (149)`, `API Routes (Reviews, POs)`, `Admin Panel Pages`, `Offline Sync & PWA`, `Create Ingredient Sheet`, `Stock Workspace`, `Admin Accounts Insight`, `Admin Invites & Middleware`, `Admin Ops & Support Bulk`, `Versioned Updates & Paddle Failures`, `Settings Pages`, `App Shell & Navigation`, `Support Ticket Desk`, `Shift`, `Admin`, `Admin (55)`, `Auth`, `Purchase Orders`, `Reviews`, `App`, `Billing (66)`, `Admin (69)`, `Email`, `Layout`, `Package`, `Admin (79)`, `Supabase (80)`, `Tutorial`, `Waste (84)`, `Trebovanje`, `Admin (89)`, `Package (90)`, `Reviews (95)`, `Schemas (96)`, `Stock (100)`, `Admin (102)`, `Marketing`, `Admin (105)`, `Billing (106)`, `Stock (107)`, `Admin (108)`, `Support`, `Purchase Orders (115)`, `Admin (119)`, `Support (120)`?**
  _High betweenness centrality (0.112) - this node is a cross-community bridge._
- **What connects `RFC-8058`, `RFC-8058`, `RFC-4180` to the rest of the system?**
  _23 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Schedule & Public Shifts` be split into smaller, more focused modules?**
  _Cohesion score 0.02738040301492078 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Dashboard Skeletons & Cards` to `Schedule & Public Shifts`, `Premium Pages & Shift UI`, `Marketing Landing Pages`, `Auth Forms & Security`, `Plans & Account Billing Pages`, `Legal Pages & FAQ Content`, `Route Error Boundaries`, `Create Recipe & Offline Drafts`, `Admin Account Actions`, `Admin Layout & Legal Consent`, `Pricing Plans & Compare`, `Recipe Detail & Food Cost`, `Daily Brief`, `App Pages & Supabase Client`, `Marketing (144)`, `POS Import`, `Pwa`, `Dashboard Client`, `Recipes Workspace`, `Support (149)`, `Admin Panel Pages`, `Batch Scaler & Recipe Calc`, `Offline Sync & PWA`, `Create Ingredient Sheet`, `Stock Workspace`, `Team & Workspace Members`, `Admin Invites & Middleware`, `Admin Ops & Support Bulk`, `Versioned Updates & Paddle Failures`, `Settings Pages`, `App Shell & Navigation`, `Support Ticket Desk`, `Admin`, `Offline`, `Stock`, `Auth`, `Purchase Orders`, `Billing (66)`, `Layout`, `Allergens`, `Package`, `Ui`, `Admin (79)`, `Waste`, `Tutorial`, `Waste (84)`, `Billing (85)`, `Trebovanje`, `Admin (89)`, `Package (90)`, `Reviews (95)`, `Stock (97)`, `Stock (100)`, `Normativi (103)`, `Marketing`, `Admin (105)`, `Billing (106)`, `Stock (107)`, `Ui (109)`, `I18N`, `Support`, `Admin (119)`, `Support (120)`, `Offline (121)`?**
  _High betweenness centrality (0.074) - this node is a cross-community bridge._
- **Should `Premium Pages & Shift UI` be split into smaller, more focused modules?**
  _Cohesion score 0.0410958904109589 - nodes in this community are weakly interconnected._
- **Why does `cn()` connect `Premium Pages & Shift UI` to `Schedule & Public Shifts`, `Marketing Landing Pages`, `Auth Forms & Security`, `Plans & Account Billing Pages`, `Legal Pages & FAQ Content`, `Route Error Boundaries`, `Dashboard Skeletons & Cards`, `Create Recipe & Offline Drafts`, `Admin Layout & Legal Consent`, `Pricing Plans & Compare`, `Recipe Detail & Food Cost`, `POS Import`, `Pwa`, `Recipes Workspace`, `Dashboard Client`, `Layout (153)`, `Batch Scaler & Recipe Calc`, `Create Ingredient Sheet`, `Stock Workspace`, `Settings Pages`, `App Shell & Navigation`, `Support Ticket Desk`, `Auth`, `Billing (66)`, `Layout`, `Allergens`, `Ui`, `Waste`, `Tutorial`, `Waste (84)`, `Trebovanje`, `Ui (94)`, `Reviews (95)`, `Stock (97)`, `Stock (100)`, `Normativi (103)`, `Marketing`, `Admin (105)`, `Stock (107)`, `Ui (109)`, `I18N`, `Admin (119)`?**
  _High betweenness centrality (0.045) - this node is a cross-community bridge._
- **Should `Admin Audit Log Schema` be split into smaller, more focused modules?**
  _Cohesion score 0.02090322580645161 - nodes in this community are weakly interconnected._