# Graph Report - webforum  (2026-12-05)

## Corpus Check
- 196 files · ~470,017 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 5910 nodes · 17490 edges · 227 communities (193 shown, 34 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 99 edges (avg confidence: 0.83)
- Token cost: 447,573 input · 0 output

## Community Hubs (Navigation)
- Schedule Planner
- Feature Pages & Purchase Orders
- Admin SQL Schema
- Billing Cards & UI
- App Route Error/Loading
- Stock Levels & History
- Server Actions & Versioned Update
- Workspace & Auth Settings
- Stock & Recipe UI Controls
- Checklist Migrations
- Trebovanje Requisitions
- Auth Pages & Legal
- Admin MFA & Audit CSV
- Admin Ops & Support
- Admin Invites
- Allergen Notices & Upsell
- Auth Forms
- Ingredients & Allergens Schema
- Schedule & Checklist Tables
- Admin Accounts
- POS Import
- Workspace Membership RLS
- Ingredient Schemas
- Normativi Export
- Admin Audit & Campaigns
- Stock Indexes
- Daily Brief Dashboard
- Plan Usage Limits
- Route Guards & Security
- Project Docs & Skills
- Support Ticket Desk
- Purchase Order Logic
- Legal Consents & Admin Invites DB
- Offline Create Sheets
- Schedule Indexes
- Allergen Export
- Shift Checklists
- Recipe Editing
- Page Intro Scenes
- Paddle & Suspensions DB
- Checklist Triggers
- Checkout Flow
- CI Workflow
- Plan Compare
- Offline Queue
- Dashboard Cluster
- Legal Cluster
- Migrations Cluster
- Migrations Cluster
- Migrations Cluster
- Calc Cluster
- Faq Cluster
- Ui Cluster
- Ui Cluster
- Supabase Cluster
- Marketing Cluster
- Layout Cluster
- Billing Cluster
- Dashboard Cluster
- Recipes Cluster
- Migrations Cluster
- Admin Cluster
- Migrations Cluster
- Waste Cluster
- Migrations Cluster
- Admin Cluster
- Email Cluster
- Supabase Cluster
- Auth Cluster
- Package Cluster
- Fix Migrations Idempotent Cluster
- (Auth) Cluster
- Layout Cluster
- Exports Cluster
- Reviews Cluster
- Offline Cluster
- Migrations Cluster
- Create Cluster
- Migrations Cluster
- Migrations Cluster
- Haccp Cluster
- Settings Cluster
- Layout Cluster
- Billing Cluster
- Schedule Cluster
- Functions Cluster
- Migrations Cluster
- Api Cluster
- Recipes Cluster
- Layout Cluster
- Auth Cluster
- Calc Cluster
- Migrations Cluster
- Reviews Cluster
- Marketing Cluster
- Billing Cluster
- Reviews Cluster
- Package Cluster
- Migrations Cluster
- Billing Cluster
- Haccp Cluster
- Generate Pwa Icons Cluster
- Ui Cluster
- Functions Cluster
- Support Cluster
- Tutorial Cluster
- Marketing Cluster
- Venues Cluster
- Waste Cluster
- Admin Cluster
- Ui Cluster
- Migrations Cluster
- Tsconfig Cluster
- Ui Cluster
- Pos Import Cluster
- Functions Cluster
- Purchase Orders Cluster
- Admin Cluster
- Billing Cluster
- Offline Cluster
- Ingredients Cluster
- Admin Cluster
- Auth Cluster
- Offline Cluster
- Pos Import Cluster
- Pos Import Cluster
- Pos Import Cluster
- Api Cluster
- Seo Cluster
- Admin Cluster
- Schedule Cluster
- Package Cluster
- Skills Cluster
- Functions Cluster
- Billing Cluster
- (App) Cluster
- Migrations Cluster
- Ui Cluster
- Security Cluster
- Alerts Cluster
- Dashboard Cluster
- Ingredients Cluster
- Check Pwa Icon Versions Cluster
- Security Cluster
- Support Cluster
- Pos Import Cluster
- Pos Import Cluster
- Migrations Cluster
- Pos Import Cluster
- Recipes Cluster
- (App) Cluster
- Dashboard Cluster
- Offline Cluster
- Manifest Cluster
- Migrations Cluster
- Migrations Cluster
- Migrations Cluster
- (App) Cluster
- Normativi Cluster
- Recipes Cluster
- Sw Cluster
- Marketing Cluster
- Recipes Cluster
- Auth Cluster
- Offline Cluster
- Legal Cluster
- Marketing Cluster
- Pwa Cluster
- Migrations Cluster
- Migrations Cluster
- Migrations Cluster
- Support Cluster
- Marketing Cluster
- Eslint.Config Cluster
- Billing Cluster
- Migrations Cluster
- Migrations Cluster
- Generate Pwa Icons Cluster
- Migrations Cluster
- Skills Cluster
- (Admin) Cluster
- Shift Cluster
- Skills Cluster
- Icons Cluster
- Config Cluster
- Package Cluster
- Landing Cluster
- Skills Cluster
- Landing Cluster
- Landing Cluster
- Generate Pwa Icons Cluster
- Migrations Cluster
- Migrations Cluster
- Migrations Cluster
- Skills Cluster
- Skills Cluster
- Migrations Cluster
- Landing Cluster
- Generate Pwa Icons Cluster
- Skills Cluster
- Skills Cluster
- .Mcp Cluster
- Postcss.Config Cluster
- Ruixen Logo Dark Cluster
- Serwist.D Cluster
- Landing Cluster

## God Nodes (most connected - your core abstractions)
1. `cn()` - 249 edges
2. `react` - 228 edges
3. `next` - 197 edges
4. `sr` - 182 edges
5. `lucide-react` - 146 edges
6. `PrimaryButton()` - 123 edges
7. `createClient` - 105 edges
8. `actionError()` - 96 edges
9. `actionData()` - 94 edges
10. `requireActionUser()` - 93 edges

## Surprising Connections (you probably didn't know these)
- `Security checklist` --semantically_similar_to--> `Security review treuplate`  [INFERRED] [semantically similar]
  .xgrok/SECURITY.md → SECURITY_REVIEW.md
- `Finding 1: service-role key in git history` --semantically_similar_to--> `Supabase security checklist`  [INFERRED] [semantically similar]
  SECURITY_REVIEW.md → .claude/skills/supabase/SKILL.md
- `RLS tenant isolation` --semantically_similar_to--> `RLS policy rules (TO clause, USING + WITH CHECK, security_invoker views)`  [INFERRED] [semantically similar]
  README.md → .claude/skills/supabase/SKILL.md
- `TreuPlate icon v3 SVG source` --semantically_similar_to--> `TreuPlate Logo (SVG brand mark)`  [INFERRED] [semantically similar]
  public/icons/icon-v3.svg → components/brand/treuplate.svg
- `LooseRpc` --calls--> `createAdminClient()`  [EXTRACTED]
  app/api/webhooks/paddle/route.ts → lib/supabase/admin.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Calculation precision and validity rules** — lib_calc_readme_waste_effective_price, lib_calc_readme_rounding_policy, lib_calc_readme_unit_families [EXTRACTED 1.00]
- **Postgres connection management rules** — _claude_skills_supabase_postgres_best_practices_references_conn_pooling, _claude_skills_supabase_postgres_best_practices_references_conn_limits, _claude_skills_supabase_postgres_best_practices_references_conn_idle_timeout, _claude_skills_supabase_postgres_best_practices_references_conn_prepared_statements [EXTRACTED 1.00]
- **Postgres concurrency and locking rules** — _claude_skills_supabase_postgres_best_practices_references_lock_advisory, _claude_skills_supabase_postgres_best_practices_references_lock_deadlock_prevention, _claude_skills_supabase_postgres_best_practices_references_lock_short_transactions, _claude_skills_supabase_postgres_best_practices_references_lock_skip_locked [EXTRACTED 1.00]
- **Postgres indexing strategy guides** — _claude_skills_supabase_postgres_best_practices_references_query_missing_indexes, _claude_skills_supabase_postgres_best_practices_references_query_composite_indexes, _claude_skills_supabase_postgres_best_practices_references_query_covering_indexes, _claude_skills_supabase_postgres_best_practices_references_query_partial_indexes, _claude_skills_supabase_postgres_best_practices_references_query_index_types, _claude_skills_supabase_postgres_best_practices_references_schema_foreign_key_indexes [INFERRED 0.85]
- **Supabase RLS and privilege security guides** — _claude_skills_supabase_postgres_best_practices_references_security_rls_basics, _claude_skills_supabase_postgres_best_practices_references_security_rls_performance, _claude_skills_supabase_postgres_best_practices_references_security_privileges [INFERRED 0.85]
- **Supabase skill documentation set** — claude_skills_supabase_skill_supabase_skill, claude_skills_supabase_references_skill_feedback, claude_skills_supabase_assets_feedback_issue_template, claude_skills_supabase_changelog [EXTRACTED 0.95]
- **Account takeover chain (no re-auth, JS-readable cookies, leaked key)** — security_review_password_change_no_reauth, security_review_js_readable_cookies, security_review_leaked_service_role_key [INFERRED 0.75]
- **TreuPlate v3 icon family** — public_icons_icon_v3_icon_source, public_icons_icon_192_v3_pwa_icon, public_icons_icon_512_v3_pwa_icon, components_brand_treuplate_treuplate_logo [INFERRED 0.85]
- **Ad story: invoice, costing screen, finished dish, brand icon** — docs_marketing_treuplate_reklama_01_racun_dobavljaca_supplier_invoice_in_kitchen, docs_marketing_treuplate_reklama_02_treuplate_kalkulacija_recipe_costing_screen, docs_marketing_treuplate_reklama_03_karadjordjeva_snicla_dish_photo, docs_marketing_treuplate_reklama_04_treuplate_ikona_app_icon [INFERRED 0.75]
- **Landing page core module screenshots** — public_landing_ingredients_ingredients_screen, public_landing_magacin_warehouse_screen, public_landing_nabavka_purchasing_screen, public_landing_pileca_supa_recipe_cost_screen [INFERRED 0.85]
- **Landing page module screenshots: recipes, shifts, requisitions** — public_landing_recepti_cena_porcije_recipe_portion_cost, public_landing_smene_cek_liste_schedule_checklists, public_landing_trebovanje_requisitions [INFERRED 0.75]

## Communities (227 total, 34 thin omitted)

### Community 0 - "Schedule Planner"
Cohesion: 0.03
Nodes (156): LockedPreview(), SchedulePage(), SchedulePageProps, Props, belgradeDay, MyShiftsEmpty(), assignmentDescription(), CellWarning (+148 more)

### Community 1 - "Feature Pages & Purchase Orders"
Cohesion: 0.04
Nodes (77): AllergensPage(), metadata, day, emailProviderConfigured(), fmtDay(), PurchaseOrderDetailPage(), AllergenMenu(), CheckoutButtonProps (+69 more)

### Community 2 - "Admin SQL Schema"
Cohesion: 0.02
Nodes (48): admin_audit_log_action_idx, admin_audit_log_actor_idx, admin_audit_log_no_truncate, admin_audit_log_no_update, admin_audit_log_occurred_at_idx, admin_notes_account_idx, billing_archive.legacy_customers, billing_archive.legacy_subscriptions (+40 more)

### Community 3 - "Billing Cards & UI"
Cohesion: 0.04
Nodes (84): BillingPlanCard(), BillingPortalCard(), ActionFeedback(), BillingAction, cancellationResult, changeResult, Feedback, ManageSubscription() (+76 more)

### Community 4 - "App Route Error/Loading"
Cohesion: 0.05
Nodes (56): Error(), Error(), IngredientsLoading(), Error(), NormativiLoading(), Error(), WasteLoading(), ManagePremiumPage() (+48 more)

### Community 5 - "Stock Levels & History"
Cohesion: 0.05
Nodes (83): HistorySheet(), HistorySheetProps, typeLabel(), typeVariant(), InventoryModal(), handleSave(), InventoryModalProps, hasInvalidPrice() (+75 more)

### Community 6 - "Server Actions & Versioned Update"
Cohesion: 0.07
Nodes (81): PATCH(), requestSchema, dismissBannerAction(), markAlertRead(), getRecipeAllergenMatrix(), isRole(), updateProfileAction(), versionConflictError() (+73 more)

### Community 7 - "Workspace & Auth Settings"
Cohesion: 0.05
Nodes (64): dynamic, runtime, SettingsLayout(), SettingsIndexPage(), TeamSettingsPage(), OfflineRoleGuard(), SHELL_ROLE_KEY, shouldClearOfflineCache() (+56 more)

### Community 8 - "Stock & Recipe UI Controls"
Cohesion: 0.05
Nodes (57): LockChip(), LockChipProps, DeleteRecipeButton(), DeleteRecipeButtonProps, RecipesWorkspaceProps, alertRank, HistorySheet, InventoryModal (+49 more)

### Community 9 - "Checklist Migrations"
Cohesion: 0.04
Nodes (54): checklist_runs_one_active_per_user_template, checklist_runs_set_updated_at, checklist_runs_template_id_idx, checklist_runs_user_id_idx, checklist_runs_venue_id_idx, checklist_templates_enforce_free_limit, public.checklist_runs, public.enforce_free_limit() (+46 more)

### Community 10 - "Trebovanje Requisitions"
Cohesion: 0.05
Nodes (59): TrebovanjePage(), ChefTrebovanje(), namesLine(), CookTrebovanje(), DAYS, formatSent(), STATUS_TONE, RequestForm() (+51 more)

### Community 11 - "Auth Pages & Legal"
Cohesion: 0.06
Nodes (39): metadata, metadata, metadata, metadata, MarketingLayout(), metadata, metadata, metadata (+31 more)

### Community 12 - "Admin MFA & Audit CSV"
Cohesion: 0.06
Nodes (57): AdminMfaPage(), dynamic, GET(), dynamic, GET(), notFound(), PLAN_FILTERS, single() (+49 more)

### Community 13 - "Admin Ops & Support"
Cohesion: 0.07
Nodes (56): BULK_FORM_ID, BulkBar(), clearSelection(), submit(), errorOf(), exportData(), Mode, selectedIds() (+48 more)

### Community 14 - "Admin Invites"
Cohesion: 0.06
Nodes (53): AdminInvitePage(), AcceptInvite(), AccountActions(), DURATIONS, errorOf(), InlineReasonAction(), ManualPlanForm(), submit() (+45 more)

### Community 15 - "Allergen Notices & Upsell"
Cohesion: 0.06
Nodes (43): AllergenNotice(), AllergenUpgradePlaceholder(), IngredientAllergenEditor(), PresenceMap, fetchMatrix(), RecipeAllergenMatrix(), DeleteAccountBody, CancelSubscription() (+35 more)

### Community 16 - "Auth Forms"
Cohesion: 0.08
Nodes (48): AuthDivider(), AuthError(), AuthField(), AuthFieldProps, ForgotPasswordForm(), onSubmit(), GoogleButton(), handleGoogle() (+40 more)

### Community 17 - "Ingredients & Allergens Schema"
Cohesion: 0.05
Nodes (34): public.get_entitlements(), public.ingredient_allergens, public.set_ingredient_allergens(), public.published_recipe_allergens(), public.check_food_cost_alert(), public.mark_alert_read(), public.refresh_recipe_cost_snapshot(), public.restock_ingredient() (+26 more)

### Community 18 - "Schedule & Checklist Tables"
Cohesion: 0.05
Nodes (47): idx_checklist_runs_user_id_updated_at, idx_checklist_templates_venue_id_updated_at, idx_ingredients_venue_id_updated_at, idx_recipes_venue_id_updated_at, idx_schedule_copy_undos_location_id, idx_schedule_employees_location_id, idx_schedule_notifications_employee_id, idx_schedule_requests_employee_id (+39 more)

### Community 19 - "Admin Accounts"
Cohesion: 0.05
Nodes (56): AdminAccountsPage(), hrefWith(), PaddleLink(), pick(), PLAN_FILTERS, Search, SOURCE_FILTERS, STATUS_CLASS (+48 more)

### Community 20 - "POS Import"
Cohesion: 0.06
Nodes (49): Error(), PosImportLoading(), loadRecipes(), loadStock(), PosImportPage(), UvozProps, UvozTabs(), VenueRow (+41 more)

### Community 21 - "Workspace Membership RLS"
Cohesion: 0.04
Nodes (27): public.is_member(), public.workspace_member_seat_count(), public.workspace_members_guard_last_owner(), workspace_members_guard_last_owner, public.accept_workspace_invite(), public.lookup_workspace_invite(), public.accept_workspace_invite(), public.accept_workspace_invite() (+19 more)

### Community 22 - "Ingredient Schemas"
Cohesion: 0.04
Nodes (53): CreateIngredientSheetProps, IngredientPricePreview(), UNIT_LABELS, BigNumber(), BigNumberProps, SIZE_CLASS, FieldHelp(), onButtonKeyDown() (+45 more)

### Community 23 - "Normativi Export"
Cohesion: 0.06
Nodes (47): dynamic, GET(), runtime, dynamic, GET(), parseIncludeSales(), parseRecipeIds(), runtime (+39 more)

### Community 24 - "Admin Audit & Campaigns"
Cohesion: 0.12
Nodes (43): AdminAuditPage(), AdminCampaignsPage(), maxDuration, AdminBannersPage(), AdminMaintenancePage(), AdminOverviewPage(), Chart(), Lamp() (+35 more)

### Community 25 - "Stock Indexes"
Cohesion: 0.06
Nodes (54): idx_ingredients_venue_id_updated_at, idx_stock_levels_venue_id_updated_at, idx_stock_moves_user_id, idx_stock_moves_venue_id_ingredient_id_created_at, idx_venues_owner_id_created_at, idx_venues_owner_id_updated_at, ingredients_log_price_change, ingredients_venue_id_idx (+46 more)

### Community 26 - "Daily Brief Dashboard"
Cohesion: 0.06
Nodes (44): BRIEF_REVENUE_DROP_PCT, BRIEF_STOCK_WARN, BRIEF_TOP_DISHES, BRIEF_WASTE_WARN_SHARE, briefAddDays(), BriefDish, BriefSales, briefSales() (+36 more)

### Community 27 - "Plan Usage Limits"
Cohesion: 0.09
Nodes (44): PlanUsageCard(), meterTone(), capLabel(), buildAttention(), EnforceFail, enforceIngredientLimit(), EnforceOk, enforcePriceHistoryAccess() (+36 more)

### Community 28 - "Route Guards & Security"
Cohesion: 0.07
Nodes (40): StandaloneFooter(), AUTH_ENTRY_ROUTES, authRoutesMissingRobotsRule(), classifyRoute(), EXACT_ROUTES, isAdminPath(), isAuthEntryPath(), isGuestPath() (+32 more)

### Community 29 - "Project Docs & Skills"
Cohesion: 0.04
Nodes (45): AGENTS.md Grok project rules, Changelog, Paddle billing and subscriptions with grace period, Phase 1 security (nonce CSP, route classes), Stock alerts and purchase orders (P8 F4), Skill feedback issue template, Supabase skill changelog, Supabase Postgres Best Practices changelog (+37 more)

### Community 30 - "Support Ticket Desk"
Cohesion: 0.08
Nodes (42): groupMessages(), initials(), Props, senderLabel(), SenderLink(), StatusPill(), TAG_LABEL, TicketDesk() (+34 more)

### Community 31 - "Purchase Order Logic"
Cohesion: 0.07
Nodes (44): hasWorkspaceFeature(), marketingConsentSchema, recordLegalConsent(), setMarketingConsent(), currentConsent(), insertLegalConsent(), createPurchaseOrderDraft(), getPurchaseOrderText() (+36 more)

### Community 32 - "Legal Consents & Admin Invites DB"
Cohesion: 0.06
Nodes (41): legal_consents_user_document_accepted_idx, legal_consents_user_id_idx, on_auth_user_legal_consents, public.legal_consents, public.record_signup_legal_consents(), public.pilot_access, public.subscriptions, subscriptions_set_updated_at (+33 more)

### Community 33 - "Offline Create Sheets"
Cohesion: 0.08
Nodes (34): CreateIngredientSheet(), focusField(), handleClose(), onSubmit(), reset(), touch(), CreatedRecipeSummary, CreateRecipeSheetProps (+26 more)

### Community 34 - "Schedule Indexes"
Cohesion: 0.06
Nodes (47): idx_schedule_assignments_location_id_employee_id, idx_schedule_copy_undos_location_id, idx_schedule_employees_location_id, idx_schedule_employees_user_id, idx_schedule_notifications_employee_id, idx_schedule_publications_location_id_published_at, idx_schedule_publications_published_by, idx_schedule_requests_decided_by (+39 more)

### Community 35 - "Allergen Export"
Cohesion: 0.07
Nodes (40): dynamic, GET(), parseRecipesParam(), runtime, onSave(), getIngredientAllergens(), IngredientAllergenItem, mapRpcError() (+32 more)

### Community 36 - "Shift Checklists"
Cohesion: 0.07
Nodes (36): ShiftIndex(), ShiftPageProps, NewTemplateButton(), groupItems(), initials(), ShiftChecklist(), ShiftEmpty(), loadMyRun() (+28 more)

### Community 37 - "Recipe Editing"
Cohesion: 0.09
Nodes (38): usePlanUiOptional(), EditedRecipeSummary, EditRecipeSheet(), onSubmit(), EditRecipeSheetProps, compatibleUnits(), createEmptyLine(), DraftLine (+30 more)

### Community 38 - "Page Intro Scenes"
Cohesion: 0.08
Nodes (42): alreadySeen(), BookScene(), Counter(), Door(), DROPS, ease, FridgeInterior(), FridgeScene() (+34 more)

### Community 39 - "Paddle & Suspensions DB"
Cohesion: 0.05
Nodes (22): public.billing_entitlement_row(), public.get_entitlements(), public.billing_entitlement_row(), public.get_entitlements(), public.get_entitlements(), billing_archive.legacy_customers, billing_archive.legacy_subscriptions, public.billing_entitlement_row() (+14 more)

### Community 40 - "Checklist Triggers"
Cohesion: 0.06
Nodes (45): checklist_runs_set_workspace, checklist_templates_enforce_free_limit, checklist_templates_set_updated_at, checklist_templates_set_workspace, checklist_templates_venue_id_idx, checklist_templates_workspace_id_idx, checklist_templates_workspace_id_name_idx, digest_runs_workspace_id_idx (+37 more)

### Community 41 - "Checkout Flow"
Cohesion: 0.11
Nodes (30): createCheckoutSession(), CheckoutPage(), metadata, requireCheckoutUser(), CheckoutButton(), handleClick(), PaddleCheckout(), annualSavings() (+22 more)

### Community 42 - "CI Workflow"
Cohesion: 0.06
Nodes (42): name, permissions, runs-on, steps, name, runs-on, steps, NEXT_PUBLIC_SITE_URL (+34 more)

### Community 43 - "Plan Compare"
Cohesion: 0.07
Nodes (34): COMPARE_PLAN_KEYS, CompareGroup, CompareRow, FLAGS, PlanKey, PLANS, PREMIUM_COMPARE_ROWS, SUPPORT (+26 more)

### Community 44 - "Offline Queue"
Cohesion: 0.14
Nodes (38): DeleteTemplateButton(), confirmDelete(), fingerprint(), OfflineCacheSeeder(), OfflineCacheSeederProps, ensureOfflinePool(), CachedIngredient, CachedTemplate (+30 more)

### Community 45 - "Dashboard Cluster"
Cohesion: 0.09
Nodes (40): AttentionList(), AttentionRow, attentionRow(), attentionRows(), AttentionWithRecipes(), AvgPortionKpi(), axisMoney(), Card() (+32 more)

### Community 46 - "Legal Cluster"
Cohesion: 0.09
Nodes (31): metadata, RefundPolicyPage(), metadata, TermsOfUsePage(), metadata, PrivacyPolicyPage(), Props, LegalDocument() (+23 more)

### Community 47 - "Migrations Cluster"
Cohesion: 0.06
Nodes (16): profiles_stripe_customer_id_key, public.stripe_webhook_events, public.schedule_rank(), public.billing_entitlement_row(), public.delete_billing_account(), public.paddle_checkout_authorizations, public.paddle_events, public.paddle_released_customers (+8 more)

### Community 48 - "Migrations Cluster"
Cohesion: 0.07
Nodes (25): account_suspensions_member_ids_gin, account_suspensions_one_active, admin_audit_log_action_idx, admin_audit_log_actor_idx, admin_audit_log_no_truncate, admin_audit_log_no_update, admin_audit_log_occurred_at_idx, admin_banners_live_idx (+17 more)

### Community 49 - "Migrations Cluster"
Cohesion: 0.07
Nodes (24): public.authorize_billing_account_deletion(), admin_alert_log_pending_idx, login_events_admin_new_ip_idx, login_events_occurred_idx, login_events_session_uidx, login_events_user_idx, public.admin_alert_log, public.admin_alert_runs (+16 more)

### Community 50 - "Calc Cluster"
Cohesion: 0.09
Nodes (32): IngredientsPage(), formatDateSr(), IngredientsWorkspace(), calculateFoodCost(), CalcUnit, effectivePrice(), FoodCostInput, foodCostPercentFromPrices() (+24 more)

### Community 51 - "Faq Cluster"
Cohesion: 0.09
Nodes (30): categories, dynamic, faqData, FaqPage(), metadata, dynamic, KakoPocetiPage(), metadata (+22 more)

### Community 52 - "Ui Cluster"
Cohesion: 0.09
Nodes (27): DeleteIngredientButton(), DeleteIngredientButtonProps, DeleteTemplateButtonProps, ChecklistItemRow(), ChecklistItemRowProps, ComboboxOption, ComboboxProps, AnyRef (+19 more)

### Community 53 - "Ui Cluster"
Cohesion: 0.09
Nodes (28): pad(), StartTimeline(), STEP_ICONS, EditorPopover(), IconProps, svgProps, BottomSheetProps, getClientHost() (+20 more)

### Community 54 - "Supabase Cluster"
Cohesion: 0.08
Nodes (32): DeferredOfflineCache(), loadRecipes(), loadTemplates(), SkladisteLoadMeta, SkladistePage(), VenueRow, RECENT_RECIPE_LIMIT, TREBOVANJE_INGREDIENTS_CAP (+24 more)

### Community 55 - "Marketing Cluster"
Cohesion: 0.11
Nodes (27): dynamic, MarketingPage(), metadata, NAV_ROUTES, AfterApp(), BeforePaper(), LandingCompare(), rows (+19 more)

### Community 56 - "Layout Cluster"
Cohesion: 0.12
Nodes (24): AppShellProps, Command, OPEN_COMMAND_PALETTE_EVENT, openCommandPalette(), MobileTopBar(), MY_ACCOUNT_HREF, ShellContext, MotionLink (+16 more)

### Community 57 - "Billing Cluster"
Cohesion: 0.14
Nodes (27): GET(), handle(), POST(), runtime, eventId, FailureRow, LooseSelect, retryPaddleEventAction() (+19 more)

### Community 58 - "Dashboard Cluster"
Cohesion: 0.11
Nodes (32): RecipePreview, belgradeTodayLabel(), greetingForHour(), greetingHourFormatter, loadDashboard(), loadOrders(), loadPriceChanges(), loadRecipeCosts() (+24 more)

### Community 59 - "Recipes Cluster"
Cohesion: 0.10
Nodes (32): RecipeFoodCost, clampPageIndex(), clampRecipePageSize(), DEFAULT_SORT, escapeIlikePattern(), isRecipeListSortColumn(), NormalizedRecipeListParams, normalizeRecipeListParams() (+24 more)

### Community 60 - "Migrations Cluster"
Cohesion: 0.06
Nodes (34): admin_banners_live_idx, checklist_runs_one_active_per_user_template, checklist_runs_sync_legacy_items, checklist_runs_template_id_idx, checklist_runs_user_id_idx, checklist_runs_venue_id_idx, checklist_runs_workspace_id_idx, idx_checklist_runs_user_id_updated_at (+26 more)

### Community 61 - "Admin Cluster"
Cohesion: 0.16
Nodes (29): AccountInsight(), Drawer(), LoginHistory(), BannerEditor(), end(), save(), BannerRow, Kind (+21 more)

### Community 62 - "Migrations Cluster"
Cohesion: 0.14
Nodes (32): checklist_templates_set_updated_at, checklist_templates_venue_id_idx, ingredient_price_history_ingredient_id_idx, ingredient_price_history_recorded_at_idx, ingredients_enforce_free_limit, ingredients_log_price_change, ingredients_set_updated_at, ingredients_venue_id_idx (+24 more)

### Community 63 - "Waste Cluster"
Cohesion: 0.13
Nodes (25): GET(), dynamic, featureForFormat(), GET(), runtime, buildWasteCsv(), escapeCsv(), HEADERS (+17 more)

### Community 64 - "Migrations Cluster"
Cohesion: 0.10
Nodes (25): idx_stock_levels_venue_id_updated_at, public.record_stock_adjustment(), stock_levels_workspace_id_idx, pos_imports_applied_sha_uidx, pos_imports_set_workspace, pos_imports_venue_created_idx, pos_imports_workspace_created_idx, pos_item_mappings_recipe_id_idx (+17 more)

### Community 65 - "Admin Cluster"
Cohesion: 0.15
Nodes (24): AdminAdminsPage(), AdminIcon(), AdminIconName, ICONS, AdminRoleSelect(), InviteAdmin(), RemoveButton(), RevokeInviteButton() (+16 more)

### Community 66 - "Email Cluster"
Cohesion: 0.13
Nodes (22): dynamic, GET(), invalid(), page(), POST(), runtime, RFC-8058, userFrom() (+14 more)

### Community 67 - "Supabase Cluster"
Cohesion: 0.14
Nodes (23): NormativiPage(), WastePage(), MyAccountPage(), ShiftChecklistPage(), InvitePage(), metadata, PageProps, MaintenancePage() (+15 more)

### Community 68 - "Auth Cluster"
Cohesion: 0.10
Nodes (24): LegalConsentPage(), metadata, queueAccountDeletionNotice(), DeleteAccountButton(), confirmDelete(), LegalConsentFields(), LegalConsentForm(), submit() (+16 more)

### Community 69 - "Package Cluster"
Cohesion: 0.09
Nodes (30): config(), devDependencies, eslint@^9.28.0, eslint-config-next@^15.5.29, @eslint/eslintrc@^3.3.1, @next/bundle-analyzer@^16.4.6, secretlint@^14.1.0, @secretlint/secretlint-rule-pattern@^13.1.0 (+22 more)

### Community 70 - "Fix Migrations Idempotent Cluster"
Cohesion: 0.08
Nodes (18): dynamic, GET(), idSchema, runtime, buildPurchaseOrderPdf(), FONT_PATH, PurchaseOrderPdfInput, bin (+10 more)

### Community 71 - "(Auth) Cluster"
Cohesion: 0.12
Nodes (22): ForgotPasswordPage(), metadata, Loading(), firstParam(), LoginPage(), metadata, Loading(), firstParam() (+14 more)

### Community 72 - "Layout Cluster"
Cohesion: 0.10
Nodes (21): inter, metadata, RootLayout(), siteUrl, softwareSchema, viewport, alt, contentType (+13 more)

### Community 73 - "Exports Cluster"
Cohesion: 0.11
Nodes (26): IngredientLineInput, ExportFile, exportKitchenData(), isCalcUnit(), mapRecipeRow(), MIME_TYPES, RecipeSourceRow, safeFileName() (+18 more)

### Community 74 - "Reviews Cluster"
Cohesion: 0.17
Nodes (26): chooseLocationSchema, chooseReviewLocation(), disconnectGoogleReviews(), loadConnection(), replySchema, replyToReview(), requireReviewManager(), syncReviewsNow() (+18 more)

### Community 75 - "Offline Cluster"
Cohesion: 0.16
Nodes (26): ChecklistItemDeltaPayload, ChecklistRunStart, clearSyncQueue(), commit(), DEAD_LETTERS_CHANGED, DeadLetterOp, enqueueSyncOp(), listSyncOps() (+18 more)

### Community 76 - "Migrations Cluster"
Cohesion: 0.08
Nodes (28): alerts_active_kind_subject_uidx, alerts_workspace_created_at_idx, alerts_workspace_unread_idx, on_auth_user_created, public.accept_workspace_invite(), public.admin_active_venue_count(), public.alerts, public.check_food_cost_alert() (+20 more)

### Community 77 - "Create Cluster"
Cohesion: 0.13
Nodes (20): CreateRecipeSheet(), handleClose(), onSubmit(), reset(), CreateTemplateSheet(), addItem(), handleClose(), onSubmit() (+12 more)

### Community 78 - "Migrations Cluster"
Cohesion: 0.13
Nodes (23): shift_checklist_items_workspace_id_idx, alerts_active_kind_subject_uidx, alerts_workspace_created_at_idx, alerts_workspace_unread_idx, digest_runs_workspace_id_idx, public.alerts, public.digest_runs, public.recipe_cost_snapshot (+15 more)

### Community 79 - "Migrations Cluster"
Cohesion: 0.12
Nodes (15): public.support_ticket_admin_get(), public.support_ticket_admin_list(), public.support_ticket_messages, public.support_ticket_unread_count(), public.support_tickets, support_ticket_messages_thread_idx, support_ticket_messages_unread_idx, support_tickets_recent_idx (+7 more)

### Community 80 - "Haccp Cluster"
Cohesion: 0.14
Nodes (20): dynamic, GET(), runtime, wrapText(), addHaccpEntrySchema, optionalText, buildHaccpPdf(), table() (+12 more)

### Community 81 - "Settings Cluster"
Cohesion: 0.16
Nodes (17): formatPct(), SettingsRestoranPage(), MarketingConsentSwitch(), toggle(), SaveBar(), SettingsAccountForm(), onSubmit(), SettingsAccountFormProps (+9 more)

### Community 82 - "Layout Cluster"
Cohesion: 0.20
Nodes (23): TutorialPage(), BottomNav(), buildCommands(), activeNavKey(), BOTTOM_NAV_COOK, BOTTOM_NAV_SEF, bottomNavRoutes(), formatBadge() (+15 more)

### Community 83 - "Billing Cluster"
Cohesion: 0.16
Nodes (22): ctaHref(), ctaLabel(), ListPricePlans(), PremiumOffer(), PremiumPage(), BillingPeriod, intervalFromPeriod(), PlanPeriodToggle() (+14 more)

### Community 84 - "Schedule Cluster"
Cohesion: 0.12
Nodes (21): displayRequestDate(), MySchedule(), RequestSheet(), ScheduleRequests(), showShift(), Locked(), scheduleHref(), ScheduleMenu() (+13 more)

### Community 85 - "Functions Cluster"
Cohesion: 0.12
Nodes (21): BillingCatalog, CatalogPrice, emptyCatalog(), getBillingCatalog, formatDinLabel(), billingIntervals, paidPlans, planForPrice() (+13 more)

### Community 86 - "Migrations Cluster"
Cohesion: 0.11
Nodes (16): public.schedule_scope(), public.is_venue_owner(), public.public_schedule_shares, public.schedule_public(), public.public_schedule_shares, public.schedule_preview(), public.schedule_public(), idx_schedule_share_links_location_id (+8 more)

### Community 87 - "Api Cluster"
Cohesion: 0.13
Nodes (20): POST(), runtime, clearFailure(), envelope, FailureInfo, lifecycleEvents, LooseRpc, looseRpc() (+12 more)

### Community 88 - "Recipes Cluster"
Cohesion: 0.13
Nodes (19): DashboardPage(), CookRecipesPage(), loadFirstVenue(), RecipesPage(), VenueTargetRow, emptyPage(), formatDateSr(), RecipeFoodCostCell (+11 more)

### Community 89 - "Layout Cluster"
Cohesion: 0.12
Nodes (19): AppLayout(), metadata, AppBanners(), AppShell(), CommandPalette(), onInputKey(), run(), normalize() (+11 more)

### Community 90 - "Auth Cluster"
Cohesion: 0.19
Nodes (17): ShiftShortage, AmrEntry, decodeJwtPayload(), mfaPending(), REMEMBER_COOKIE, SESSION_MAX_AGE_S, sessionExpired(), sessionSignedInAt() (+9 more)

### Community 91 - "Calc Cluster"
Cohesion: 0.13
Nodes (24): buildShoppingList(), calculateBatchScale(), calculateOvenCapacity(), clampServings(), DisplayQuantity, formatScaledQuantity(), formatSrNumber(), MAX_SERVINGS (+16 more)

### Community 92 - "Migrations Cluster"
Cohesion: 0.11
Nodes (18): public.add_waste_correction(), public.get_entitlements(), public.waste_report(), public.waste_report_summary(), public.waste_entries, public.waste_entries_reject_mutation(), public.waste_report(), public.waste_report_summary() (+10 more)

### Community 93 - "Reviews Cluster"
Cohesion: 0.15
Nodes (20): dynamic, GET(), runtime, dynamic, GET(), runtime, authOrigin(), isOwnDeploymentOrigin() (+12 more)

### Community 94 - "Marketing Cluster"
Cohesion: 0.16
Nodes (15): ctaClass, primaryCtaClass, secondaryCtaClass, textLinkClass, LandingPilot(), LandingPricing(), MobileCta(), ctaHref() (+7 more)

### Community 95 - "Billing Cluster"
Cohesion: 0.13
Nodes (20): getMemberLimitForPlan(), MEMBER_LIMITS, memberLimitFromEntitlements(), plansMemberLimit(), grantPlan(), isActiveManualGrant(), isActivePilotGrant(), ManualGrant (+12 more)

### Community 96 - "Reviews Cluster"
Cohesion: 0.14
Nodes (19): ApiLocation, clip(), GoogleApiReview, isLocationName(), isoOrNull(), locationOptions(), NEGATIVE_MAX_RATING, NormalizedReview (+11 more)

### Community 97 - "Package Cluster"
Cohesion: 0.08
Nodes (24): dependencies, framer-motion@^12.15.0, idb-keyval@^6.3.0, lucide-react@^0.511.0, next@^15.5.29, @paddle/paddle-js@^1.6.6, @paddle/paddle-node-sdk@^3.12.0, @pdf-lib/fontkit@^1.1.1 (+16 more)

### Community 98 - "Migrations Cluster"
Cohesion: 0.19
Nodes (22): public.schedule_assignments, public.schedule_command(), public.schedule_copy_undos, public.schedule_employees, public.schedule_load(), public.schedule_locations, public.schedule_notifications, public.schedule_preview() (+14 more)

### Community 99 - "Billing Cluster"
Cohesion: 0.23
Nodes (20): cancellationSchema, POST(), changePlanSchema, POST(), requireManageableSubscription(), BillingConflict, changePaddlePlan(), isBillingLockUnavailable() (+12 more)

### Community 100 - "Haccp Cluster"
Cohesion: 0.14
Nodes (20): HaccpPage(), CCP_ICON, dayFormat, entryAlert(), formatTemp(), HaccpHero(), HaccpListEntry, HaccpPage() (+12 more)

### Community 101 - "Generate Pwa Icons Cluster"
Cohesion: 0.09
Nodes (16): brandMark, accent, assertSingleVersion(), background, configPath, CRC_TABLE, __dirname, extractVersion() (+8 more)

### Community 102 - "Ui Cluster"
Cohesion: 0.11
Nodes (21): allItems, CommandPalette(), containsId(), DemoOne(), fadeLabel, flatMockData, flattenItems(), itemVariants (+13 more)

### Community 103 - "Functions Cluster"
Cohesion: 0.11
Nodes (12): bodySchema, bodySchema, emailField, allowedOrigins(), corsHeaders(), GetEnv, LOCALHOST_ORIGINS, toOrigin() (+4 more)

### Community 104 - "Support Cluster"
Cohesion: 0.16
Nodes (18): SupportPage(), requireUser(), findTicket(), loadAdminSupportTickets(), loadSupportMessages(), loadSupportTickets(), pageNumber(), readSupportSearch() (+10 more)

### Community 105 - "Tutorial Cluster"
Cohesion: 0.14
Nodes (18): metadata, NavKey, NavRoute, fold(), readProgress(), TutorialGuide(), resetProgress(), toggleRead() (+10 more)

### Community 106 - "Marketing Cluster"
Cohesion: 0.14
Nodes (16): HeroRotatingWord(), LandingHero(), titleLead, titleWords, HOLD_MS, LivePortionTicket(), money, EXAMPLE (+8 more)

### Community 107 - "Venues Cluster"
Cohesion: 0.11
Nodes (18): alertIdSchema, MarkAlertReadInput, markAlertReadSchema, TargetFoodCostPct, targetFoodCostPctSchema, updateRecipeFoodCostTargetSchema, updateRecipeSellingPriceNetSchema, computeRecipeStats() (+10 more)

### Community 108 - "Waste Cluster"
Cohesion: 0.16
Nodes (19): canSeeCosts(), addWasteCorrection(), addWasteEntry(), listWasteEntries(), loadWasteMonthSummary(), mapCookEntry(), mapEntry(), mapRpcError() (+11 more)

### Community 109 - "Admin Cluster"
Cohesion: 0.22
Nodes (17): AdminStatsPage(), COLORS, Kpi(), LoginChart(), monthLabel(), MonthlyChart(), MONTHS, Row() (+9 more)

### Community 110 - "Ui Cluster"
Cohesion: 0.15
Nodes (17): COMPARE_PLANS, COMPARE_TABLE_GROUPS, LABELS, PlanCompare(), PLANS, ComparisonFeature, ComparisonGroup, ComparisonPlan (+9 more)

### Community 111 - "Migrations Cluster"
Cohesion: 0.10
Nodes (20): checklist_runs_set_updated_at, ingredients_set_updated_at, normalize_subscription_plan_input, pos_item_mappings_recipe_id_idx, pos_item_mappings_set_updated_at, pos_item_mappings_set_workspace, pos_item_mappings_workspace_id_idx, profiles_set_updated_at (+12 more)

### Community 112 - "Tsconfig Cluster"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 113 - "Ui Cluster"
Cohesion: 0.18
Nodes (18): addMonths(), Calendar(), go(), handleKeyDown(), CalendarProps, DatePickerProps, formatDateSr(), longFmt (+10 more)

### Community 114 - "Pos Import Cluster"
Cohesion: 0.21
Nodes (16): belgradePreviousMonthBounds(), belgradePreviousQuarterBounds(), boundsForPreset(), detectPreset(), NormativiPeriodPreset, belgradeToday(), belgradeYesterday(), coerceCellDate() (+8 more)

### Community 115 - "Functions Cluster"
Cohesion: 0.16
Nodes (12): confirmation, failure(), POST(), runtime, sessionClaims, verifiedTokenSessionId(), confirmationSchema, sessionSchema (+4 more)

### Community 116 - "Purchase Orders Cluster"
Cohesion: 0.17
Nodes (14): Props, PurchaseOrdersPage(), PurchaseOrdersClient(), pickStatus(), syncUrl(), asPoStatus(), belgradeDay(), matchesPoSearch() (+6 more)

### Community 117 - "Admin Cluster"
Cohesion: 0.25
Nodes (14): MfaSetup(), Mode, Runner, StepUpContext, StepUpProvider(), close(), verify(), Ctx (+6 more)

### Community 118 - "Billing Cluster"
Cohesion: 0.12
Nodes (14): Entitlements, features, featureSchema, Limit, limitSchema, nullableLimit, BillingFeature, Client (+6 more)

### Community 119 - "Offline Cluster"
Cohesion: 0.22
Nodes (17): getChecklistRunAlias(), ChecklistSyncOp, Client, completeChecklistRun(), createChecklistRun(), ensureRun(), flushChecklistSyncQueue(), flushing (+9 more)

### Community 120 - "Ingredients Cluster"
Cohesion: 0.23
Nodes (15): dynamic, json(), POST(), runtime, EXCEL_IMPORT_MAX_BYTES, ImportPlan, applyImportPlan(), err() (+7 more)

### Community 121 - "Admin Cluster"
Cohesion: 0.18
Nodes (13): ensureVenueForUser(), GET(), AppBanner, FAILED_GATE, getRequestGate, isSafeInternalLink(), OPEN_GATE, RequestGate (+5 more)

### Community 122 - "Auth Cluster"
Cohesion: 0.18
Nodes (14): metadata, MfaChallengePage(), startEnroll(), verify(), Factor, MfaChallengeForm(), onSubmit(), OtpCodeInput() (+6 more)

### Community 123 - "Offline Cluster"
Cohesion: 0.14
Nodes (5): WorkspaceBootstrap(), useWorkspaceStore, WorkspaceStoreState, zustand@^5.0.5, zustand

### Community 124 - "Pos Import Cluster"
Cohesion: 0.24
Nodes (14): RFC-4180, detectDelimiter(), firstLogicalLine(), parseCsv(), parseCsvRows(), stripBom(), detectPosFileKind(), isLegacyXlsFile() (+6 more)

### Community 125 - "Pos Import Cluster"
Cohesion: 0.12
Nodes (16): ApplyPosImportInput, applyPosImportLineSchema, applyPosImportRememberSchema, applyPosImportSchema, listPosImportsSchema, listPosMappingsSchema, portionsSchema, PosImportParseResponse (+8 more)

### Community 126 - "Pos Import Cluster"
Cohesion: 0.18
Nodes (11): cellToString(), isOleCompoundDocument(), parseXlsx(), PosImportXlsError, assertSafeXlsxArchive(), findEndOfCentralDirectory(), inflateRawAsync, Limits (+3 more)

### Community 127 - "Api Cluster"
Cohesion: 0.19
Nodes (10): dynamic, jsonError(), POST(), runtime, isParsePosFileError(), POS_IMPORT_MAX_BYTES, posFormatModeSchema, PosFormatMode (+2 more)

### Community 128 - "Seo Cluster"
Cohesion: 0.19
Nodes (12): robots(), lastModifiedFor(), LEGAL_PATHS, sitemap(), ROBOTS_DISALLOW, SITEMAP_PATHS, LEGAL_LAST_UPDATED, DEFAULT_DESCRIPTION (+4 more)

### Community 129 - "Admin Cluster"
Cohesion: 0.26
Nodes (12): AdminSearch(), close(), go(), onKeyDown(), adminSearchAction(), EMPTY_SEARCH, paddleDashboardUrl(), SEARCH_GROUP_LABEL (+4 more)

### Community 130 - "Schedule Cluster"
Cohesion: 0.14
Nodes (14): collectKeys(), parsePublicSchedule(), PUBLIC_ASSIGNMENT_KEYS, PUBLIC_EMPLOYEE_KEYS, PUBLIC_SCHEDULE_ROOT_KEYS, PUBLIC_SHARE_FORBIDDEN_KEY_PATTERN, publicAssignmentSchema, publicEmployeeSchema (+6 more)

### Community 131 - "Package Cluster"
Cohesion: 0.12
Nodes (16): scripts, build, check:pwa-icons, db:types, dev, fonts:og, lint, lint:secrets (+8 more)

### Community 132 - "Skills Cluster"
Cohesion: 0.14
Nodes (13): Enable pg_stat_statements for Query Analysis, Maintain Table Statistics with VACUUM and ANALYZE, Create Composite Indexes for Multi-Column Queries, Use Covering Indexes to Avoid Table Lookups, Choose the Right Index Type for Your Data, Add Indexes on WHERE and JOIN Columns, Use Partial Indexes for Filtered Queries, Add Constraints Safely in Migrations (+5 more)

### Community 133 - "Functions Cluster"
Cohesion: 0.26
Nodes (12): inputSchema, POST(), runtime, hasPremium(), CheckoutResult, createCheckoutTransaction(), PaddleCustomer, cancelCustomerBilling() (+4 more)

### Community 134 - "Billing Cluster"
Cohesion: 0.25
Nodes (12): AccountPricingPage(), metadata, AccountPremium(), recommendedPlan(), PremiumPlanCard, PremiumPlans(), BillingSummary, tryLoadTiers() (+4 more)

### Community 135 - "(App) Cluster"
Cohesion: 0.21
Nodes (13): CookRecipePage(), RecipeFoodCostPage(), RecipeItemRow, RecipePageProps, RecipePriceHistory(), toCalcUnit(), LoadState, OfflineRecipeClient() (+5 more)

### Community 136 - "Migrations Cluster"
Cohesion: 0.18
Nodes (6): haccp_entries_before_insert, haccp_entries_no_update, haccp_entries_workspace_created_idx, public.haccp_entries, public.haccp_entries_before_insert(), public.get_entitlements()

### Community 137 - "Ui Cluster"
Cohesion: 0.19
Nodes (11): NonceContext, useNonce(), AnimatedNumber(), AnimatedNumberProps, LimitMeter(), LimitMeterProps, ProgressBar(), ProgressBarProps (+3 more)

### Community 138 - "Security Cluster"
Cohesion: 0.33
Nodes (10): onRequestError, register(), scrubData(), scrubPath(), scrubSentryEvent(), scrubText(), scrubUrl(), SENSITIVE_HEADERS (+2 more)

### Community 139 - "Alerts Cluster"
Cohesion: 0.20
Nodes (12): buildWidgetRow(), FoodCostWidgetRow, sortOverTargetRows(), buildPriceSuggestion(), ceilMoney(), CostShareIngredient, foodCostDiffPp(), formatDiffPp() (+4 more)

### Community 140 - "Dashboard Cluster"
Cohesion: 0.18
Nodes (13): chartWeekday, FoodCostDay, FoodCostHero, foodCostHero(), FoodCostSeries, foodCostSeries(), HeroChip, heroChip() (+5 more)

### Community 141 - "Ingredients Cluster"
Cohesion: 0.18
Nodes (14): detectImportColumns(), EXCEL_IMPORT_MAX_ROWS, ExistingIngredient, HEADER_ALIASES, ImportColumns, ImportPreviewRow, ImportStatus, ImportUnit (+6 more)

### Community 142 - "Check Pwa Icon Versions Cluster"
Cohesion: 0.14
Nodes (13): actual, configPath, configVersion, expected, extra, extractVersion(), icons, manifest (+5 more)

### Community 143 - "Security Cluster"
Cohesion: 0.27
Nodes (11): ACCEPTED_TYPES, POST(), allowCspLog(), blockedSource(), CSP_REPORT_MAX_BYTES, CspViolation, isRecord(), pageUrl() (+3 more)

### Community 144 - "Support Cluster"
Cohesion: 0.26
Nodes (12): body, createSupportTicket(), isRateLimited(), markSupportRepliesRead(), reply, resolveSupportTicket(), sendReply(), sendStaffTicketReply() (+4 more)

### Community 145 - "Pos Import Cluster"
Cohesion: 0.23
Nodes (11): Acc, aggregatePosTable(), AggregateResult, roundMoney(), roundQty(), parsePosNumber(), PosColumnMapping, PosImportParseResult (+3 more)

### Community 146 - "Pos Import Cluster"
Cohesion: 0.32
Nodes (12): detectColumns(), FIXED_COLUMNS, AMOUNT_ALIASES, DATE_ALIASES, isAmountHeader(), isDateHeader(), isNameHeader(), isQtyHeader() (+4 more)

### Community 147 - "Migrations Cluster"
Cohesion: 0.16
Nodes (8): idx_stock_moves_user_id, idx_stock_moves_venue_id_ingredient_id_created_at, stock_moves_workspace_id_idx, public.normativ_sales(), public.record_manual_sale(), public.undo_manual_sale(), recipe_sales_manual_sale_recipe_uidx, public.consumption_variance()

### Community 148 - "Pos Import Cluster"
Cohesion: 0.23
Nodes (12): BestRecipeMatch, bestRecipeMatch(), bigramCounts(), diceCoefficient(), MATCH_SCORE_HIGH, MATCH_SCORE_MEDIUM, MatchBand, matchBand() (+4 more)

### Community 149 - "Recipes Cluster"
Cohesion: 0.22
Nodes (11): COOK_MAX_PORTIONS, COOK_MIN_PORTIONS, CookRecipeDetail, CookRecipeItem, CookRecipeRow, loadCookRecipes(), num(), ServerClient (+3 more)

### Community 150 - "(App) Cluster"
Cohesion: 0.21
Nodes (10): first(), metadata, ReviewsPage(), SearchParams, ReviewItem, ReviewsConnection, reviewsCopy, LocationOption (+2 more)

### Community 151 - "Dashboard Cluster"
Cohesion: 0.29
Nodes (12): Block(), BriefBody(), BriefFallback(), DailyBrief(), dayLabel(), SalesBlock(), Shell(), StockBlock() (+4 more)

### Community 152 - "Offline Cluster"
Cohesion: 0.27
Nodes (11): clearCacheStorage(), clearUserIndexedDb(), deleteDatabase(), USER_IDB_NAMES, clearOfflineCache(), clearOfflineCacheForUser(), OFFLINE_CACHE_DB_NAME, resetOfflineUserIdCache() (+3 more)

### Community 153 - "Manifest Cluster"
Cohesion: 0.17
Nodes (11): background_color, description, display, icons, lang, name, orientation, scope (+3 more)

### Community 154 - "Migrations Cluster"
Cohesion: 0.30
Nodes (11): public.enforce_stock_item_limit(), public.stock_levels, public.stock_moves, stock_levels_enforce_free_limit, stock_levels_ingredient_id_idx, stock_levels_set_updated_at, stock_levels_venue_id_idx, stock_moves_created_at_idx (+3 more)

### Community 155 - "Migrations Cluster"
Cohesion: 0.30
Nodes (10): public.waste_entries, waste_entries_before_insert, waste_entries_client_id_uidx, waste_entries_corrects_entry_uidx, waste_entries_ingredient_id_idx, waste_entries_no_delete, waste_entries_no_update, waste_entries_recipe_id_idx (+2 more)

### Community 156 - "Migrations Cluster"
Cohesion: 0.17
Nodes (3): tmp_pos_deductions, tmp_pos_recipe_portions, tmp_pos_sale_lines

### Community 157 - "(App) Cluster"
Cohesion: 0.25
Nodes (10): BatchScalerPage(), parseBaseTimeMinutes(), parseIngredientMeta(), ScalerPageProps, toScalerUnit(), BatchScalerIngredient, defaultPackageSize(), ScalerUnit (+2 more)

### Community 158 - "Normativi Cluster"
Cohesion: 0.20
Nodes (5): defaultSelection(), formatPeriod(), isoValid(), monthGenitive(), NormativiWorkspace()

### Community 159 - "Recipes Cluster"
Cohesion: 0.31
Nodes (9): CookRecipeDetail(), quantityLabel(), SCALER_UNITS, isAllergenCode(), cookSr, clampCookPortions(), formatDotDate(), preparationBlocks() (+1 more)

### Community 160 - "Sw Cluster"
Cohesion: 0.24
Nodes (8): PUBLIC_DOCUMENT_PATHS, serwist, WorkerGlobalScope, APP_CACHE_PREFIXES, APP_RUNTIME_CACHE_NAMES, LEGACY_PUBLIC_NAVIGATIONS_CACHE_NAME, serwist@^9.6.0, serwist

### Community 161 - "Marketing Cluster"
Cohesion: 0.33
Nodes (8): approvedDate, barcode(), formatApproved(), SocialProof(), LandingTestimonial, landingTestimonials, partnerLogos, pilotRestaurantCount

### Community 162 - "Recipes Cluster"
Cohesion: 0.20
Nodes (3): BatchScaler(), formatFactor(), formatShoppingListText()

### Community 163 - "Auth Cluster"
Cohesion: 0.36
Nodes (6): metadata, ResetPasswordPage(), AmrClaim, hasFreshRecoveryAmr(), isFreshRecoverySession(), RECOVERY_WINDOW_SECONDS

### Community 164 - "Offline Cluster"
Cohesion: 0.33
Nodes (5): metadata, OfflineFallbackPage(), OfflineSync(), OfflineSyncResult, syncOfflineQueues()

### Community 165 - "Legal Cluster"
Cohesion: 0.44
Nodes (7): AnalyticsConsentBanner(), ANALYTICS_CONSENT_STORAGE_KEY, ANALYTICS_ENABLED, AnalyticsConsent, canLoadAnalytics(), readAnalyticsConsent(), writeAnalyticsConsent()

### Community 166 - "Marketing Cluster"
Cohesion: 0.28
Nodes (7): modules, stations, times, total, icons, ModulesShowcase(), ShowcaseModule

### Community 167 - "Pwa Cluster"
Cohesion: 0.50
Nodes (7): InstallHint(), InstallHintProps, bumpVisitCount(), dismissInstallHint(), getVisitCount(), isInstallHintDismissed(), safeStorage()

### Community 168 - "Migrations Cluster"
Cohesion: 0.39
Nodes (7): manual_entitlements_ends_at_idx, manual_entitlements_no_overlap, manual_entitlements_pilot_source_key, manual_entitlements_user_idx, public.active_manual_entitlement(), public.manual_entitlements, public.manual_entitlements_no_overlap()

### Community 169 - "Migrations Cluster"
Cohesion: 0.31
Nodes (4): paddle_webhook_failures_open_idx, public.paddle_webhook_failure_clear(), public.paddle_webhook_failure_record(), public.paddle_webhook_failures

### Community 170 - "Migrations Cluster"
Cohesion: 0.43
Nodes (6): idx_shift_checklist_items_checked_by, idx_shift_checklist_items_run_id, idx_shift_checklist_items_updated_at, public.shift_checklist_items, public.shift_checklist_items_set_updated_at(), shift_checklist_items_touch

### Community 171 - "Support Cluster"
Cohesion: 0.48
Nodes (3): StaffTicketUpdates(), useSupportTicketUpdates(), useSupportUnread()

### Community 172 - "Marketing Cluster"
Cohesion: 0.29
Nodes (7): Problem: food cost buried in unreadable supplier invoices, Chef holding blurred supplier invoice in dark kitchen, Portion cost 364,40 din, food cost 30,6%, target 28-32%, Treuplate recipe costing screen (Karadjordjeva snicla), Suggested selling price 1.220 din for 30% target, Karadjordjeva snicla plated by chef, Treuplate app icon (orange cloche on dark)

### Community 173 - "Eslint.Config Cluster"
Cohesion: 0.29
Nodes (4): compat, __dirname, eslintConfig, __filename

### Community 174 - "Billing Cluster"
Cohesion: 0.33
Nodes (5): loadTiers(), readPriceId(), TIER_DEFINITIONS, TierInterval, TierName

### Community 175 - "Migrations Cluster"
Cohesion: 0.29
Nodes (4): purchase_order_items_ingredient_id_idx, purchase_orders_created_by_idx, stock_movements_created_by_idx, waste_entries_created_by_idx

### Community 177 - "Generate Pwa Icons Cluster"
Cohesion: 0.33
Nodes (5): arcPoints(), pathToContours(), moveTo(), pushContour(), tokenizePath()

### Community 178 - "Migrations Cluster"
Cohesion: 0.33
Nodes (3): public.billing_locks, public.finish_stripe_event(), public.stripe_events

### Community 179 - "Skills Cluster"
Cohesion: 0.33
Nodes (6): Use UPSERT for Insert-or-Update Operations, Use Advisory Locks for Application-Level Locking, Prevent Deadlocks with Consistent Lock Ordering, Keep Transactions Short to Reduce Lock Contention, Use SKIP LOCKED for Non-Blocking Queue Processing, SELECT FOR UPDATE row locking

### Community 181 - "Shift Cluster"
Cohesion: 0.60
Nodes (5): getAudioContext(), notifyTimerEnd(), playTimerEndSound(), signalTimerEnd(), vibrateTimerEnd()

### Community 183 - "Skills Cluster"
Cohesion: 0.40
Nodes (5): Configure Idle Connection Timeouts, Set Appropriate Connection Limits, Use Connection Pooling for All Applications, Use Prepared Statements Correctly with Pooling, PgBouncer transaction-mode pooling

### Community 184 - "Icons Cluster"
Cohesion: 0.50
Nodes (5): Food cloche on plate motif, TreuPlate Logo (SVG brand mark), PWA Icon 192 (v3), PWA Icon 512 (v3), TreuPlate icon v3 SVG source

### Community 185 - "Config Cluster"
Cohesion: 0.40
Nodes (4): LEGAL_ADDRESS, LEGAL_COMPANY_NAME, LEGAL_EMAIL, LEGAL_LAST_UPDATED

### Community 186 - "Package Cluster"
Cohesion: 0.40
Nodes (5): cross-spawn@>=7.0.0 <7.1.0, postcss, rollup@>=3.0.0 <3.30.0, pnpm, overrides

### Community 187 - "Landing Cluster"
Cohesion: 0.40
Nodes (5): Stock status badges and level bars (Nestalo, Kritično, Nisko, OK), Stanje (warehouse/magacin stock) screen screenshot, Purchase orders per supplier (narudzbenice), Nabavka (purchasing) screen screenshot, Warehouse table placeholder (wireframe)

### Community 188 - "Skills Cluster"
Cohesion: 0.50
Nodes (3): Choose Appropriate Data Types, Use Lowercase Identifiers for Compatibility, Select Optimal Primary Key Strategy

### Community 189 - "Landing Cluster"
Cohesion: 0.50
Nodes (4): Free plan ingredient limit bar (3/20), Sastojci (Ingredients) list screen screenshot, Portion cost, suggested price and 30% food cost, Pileca supa recipe cost calculator screenshot

### Community 190 - "Landing Cluster"
Cohesion: 0.50
Nodes (4): Placeholder wireframe for trebovanje screenshot (sidebar + checklist rows, orange accent), Shift prep checklist: Jutarnja priprema (progress ring 1/2, Zavrsi smenu button, mobile-style, screen stays on), Weekly schedule and shift checklists screen (employee x day grid, morning 07-15 / afternoon 15-23, opening/closing checklist 3/6), Trebovanje requisitions screen (kitchen requests to warehouse, status badges Zatrazeno/Delimicno/Izdato, summary cards)

### Community 191 - "Generate Pwa Icons Cluster"
Cohesion: 0.50
Nodes (4): fillContours(), insideRoundRect(), render(), setPx()

### Community 195 - "Skills Cluster"
Cohesion: 0.67
Nodes (3): Use tsvector for Full-Text Search, Index JSONB Columns for Efficient Querying, GIN index

### Community 196 - "Skills Cluster"
Cohesion: 0.67
Nodes (3): Writing Guidelines for Postgres References, Postgres Rule Section Definitions, Postgres Reference Rule Template

### Community 198 - "Landing Cluster"
Cohesion: 0.67
Nodes (3): Food cost target 28-32% indicator, Recipe portion cost screen: Karadjordjeva snicla (ingredients table, portion price 364,40 din, food cost 30,6%, suggested price 1.220 din), Food cost calculator: Pileca supa (live ingredient inputs, portion cost 200 din, price with VAT 800 din, food cost 30%)

### Community 199 - "Generate Pwa Icons Cluster"
Cohesion: 0.67
Nodes (3): chunk(), crc32(), encodePng()

## Knowledge Gaps
- **62 isolated node(s):** `RFC-4180`, `RFC-8058`, `RFC-8058`, `Stock alerts and purchase orders (P8 F4)`, `Accessibility rules (contrast, focus, 44px tap)` (+57 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1691 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **34 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `Auth Pages & Legal` to `Seo Cluster`, `Feature Pages & Purchase Orders`, `Admin Cluster`, `Billing Cards & UI`, `App Route Error/Loading`, `Schedule Planner`, `Billing Cluster`, `(App) Cluster`, `Workspace & Auth Settings`, `Stock & Recipe UI Controls`, `Stock Levels & History`, `Trebovanje Requisitions`, `Admin MFA & Audit CSV`, `Admin Ops & Support`, `Admin Invites`, `Allergen Notices & Upsell`, `Auth Forms`, `Support Cluster`, `Ui Cluster`, `Admin Accounts`, `POS Import`, `(App) Cluster`, `Ingredient Schemas`, `Admin Audit & Campaigns`, `Route Guards & Security`, `(App) Cluster`, `Support Ticket Desk`, `Purchase Order Logic`, `Server Actions & Versioned Update`, `Offline Create Sheets`, `Marketing Cluster`, `Auth Cluster`, `Shift Checklists`, `Offline Cluster`, `Page Intro Scenes`, `Legal Cluster`, `Marketing Cluster`, `Checkout Flow`, `Recipe Editing`, `Support Cluster`, `Dashboard Cluster`, `Legal Cluster`, `Faq Cluster`, `(Admin) Cluster`, `Ui Cluster`, `Ui Cluster`, `Marketing Cluster`, `Layout Cluster`, `Billing Cluster`, `Admin Cluster`, `Admin Cluster`, `Email Cluster`, `Supabase Cluster`, `Auth Cluster`, `Package Cluster`, `(Auth) Cluster`, `Layout Cluster`, `Reviews Cluster`, `Create Cluster`, `Settings Cluster`, `Layout Cluster`, `Billing Cluster`, `Layout Cluster`, `Auth Cluster`, `Reviews Cluster`, `Marketing Cluster`, `Package Cluster`, `Haccp Cluster`, `Support Cluster`, `Tutorial Cluster`, `Marketing Cluster`, `Admin Cluster`, `Admin Cluster`, `Admin Cluster`, `Auth Cluster`?**
  _High betweenness centrality (0.133) - this node is a cross-community bridge._
- **What connects `RFC-4180`, `RFC-8058`, `RFC-8058` to the rest of the system?**
  _62 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Schedule Planner` be split into smaller, more focused modules?**
  _Cohesion score 0.026622110832637148 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Feature Pages & Purchase Orders` to `Schedule Planner`, `Admin Cluster`, `Billing Cards & UI`, `App Route Error/Loading`, `Stock Levels & History`, `Billing Cluster`, `Workspace & Auth Settings`, `(App) Cluster`, `Stock & Recipe UI Controls`, `Ui Cluster`, `Auth Pages & Legal`, `Admin MFA & Audit CSV`, `Admin Ops & Support`, `Admin Invites`, `Allergen Notices & Upsell`, `Auth Forms`, `Support Cluster`, `Trebovanje Requisitions`, `POS Import`, `Ingredient Schemas`, `Admin Audit & Campaigns`, `Support Ticket Desk`, `Recipes Cluster`, `Offline Create Sheets`, `Offline Cluster`, `Legal Cluster`, `Page Intro Scenes`, `Marketing Cluster`, `Pwa Cluster`, `Checkout Flow`, `Recipe Editing`, `Support Cluster`, `Offline Queue`, `Dashboard Cluster`, `Legal Cluster`, `Faq Cluster`, `(Admin) Cluster`, `Ui Cluster`, `Supabase Cluster`, `Marketing Cluster`, `Layout Cluster`, `Ui Cluster`, `Admin Cluster`, `Admin Cluster`, `Supabase Cluster`, `Auth Cluster`, `Package Cluster`, `(Auth) Cluster`, `Create Cluster`, `Settings Cluster`, `Layout Cluster`, `Billing Cluster`, `Functions Cluster`, `Recipes Cluster`, `Layout Cluster`, `Auth Cluster`, `Marketing Cluster`, `Package Cluster`, `Haccp Cluster`, `Ui Cluster`, `Support Cluster`, `Tutorial Cluster`, `Marketing Cluster`, `Ui Cluster`, `Ui Cluster`, `Admin Cluster`, `Admin Cluster`, `Auth Cluster`, `Offline Cluster`?**
  _High betweenness centrality (0.074) - this node is a cross-community bridge._
- **Should `Feature Pages & Purchase Orders` be split into smaller, more focused modules?**
  _Cohesion score 0.04131680661068906 - nodes in this community are weakly interconnected._
- **Why does `cn()` connect `Billing Cards & UI` to `Schedule Planner`, `Feature Pages & Purchase Orders`, `App Route Error/Loading`, `Stock Levels & History`, `Billing Cluster`, `Workspace & Auth Settings`, `Stock & Recipe UI Controls`, `Ui Cluster`, `Trebovanje Requisitions`, `Auth Pages & Legal`, `Allergen Notices & Upsell`, `Auth Forms`, `POS Import`, `Ingredient Schemas`, `Support Ticket Desk`, `Recipes Cluster`, `Offline Create Sheets`, `Recipes Cluster`, `Recipe Editing`, `Pwa Cluster`, `Checkout Flow`, `Offline Queue`, `Dashboard Cluster`, `Faq Cluster`, `Ui Cluster`, `Ui Cluster`, `Marketing Cluster`, `Layout Cluster`, `Auth Cluster`, `(Auth) Cluster`, `Create Cluster`, `Settings Cluster`, `Layout Cluster`, `Billing Cluster`, `Layout Cluster`, `Marketing Cluster`, `Haccp Cluster`, `Ui Cluster`, `Tutorial Cluster`, `Marketing Cluster`, `Ui Cluster`, `Admin Cluster`?**
  _High betweenness centrality (0.047) - this node is a cross-community bridge._
- **Should `Admin SQL Schema` be split into smaller, more focused modules?**
  _Cohesion score 0.021295089091699262 - nodes in this community are weakly interconnected._