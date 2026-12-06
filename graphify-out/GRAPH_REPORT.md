# Graph Report - webforum  (2026-12-05)

## Corpus Check
- Large corpus: 902 files · ~481,298 words. Semantic extraction will be expensive (many Claude tokens). Consider running on a subfolder.

## Summary
- 6110 nodes · 18889 edges · 252 communities (212 shown, 40 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 115 edges (avg confidence: 0.84)
- Token cost: 666,932 input · 0 output

## Community Hubs (Navigation)
- Stock Workspace & History
- Admin Account Actions
- Auth Layouts & UI Controls
- Admin Audit SQL Schema
- Feature Pages (Allergens, Normativi, Reviews)
- Recipes Workspace & DataTable
- Google Reviews Integration
- Ingredient Creation & Food Cost Calc
- Export Routes & Waste Actions
- POS & Excel Import UI
- Support Tickets
- Purchase Orders & Versioned Update
- Schedule/Checklist RLS Migrations
- Workspace Permissions & Settings
- Admin Banners & Campaigns
- Marketing Landing Page
- Account Settings & Security
- Auth Actions & Callback
- Alert & Stock Indexes
- Toasts, Sheets & MFA UI
- Admin Accounts Loader
- List Prices & Plan Cards
- Tenant Isolation & Membership
- Admin Invites & Pilot Access SQL
- Schedule & Digest Indexes
- Schedule Page
- Versioned Domain Updates
- Premium Guards & Cost Functions
- CSP, Middleware & Admin Invite
- Floor Plan Editor
- Daily Brief & Variance
- Page Intro Animations
- Dashboard Client & First Run
- Schedule Grid Editor
- App Page Routes
- Trebovanje Requisitions
- CI Workflow
- Plan Compare & Entitlements
- Suppliers & Allergens Schema
- Admin Panel Core SQL
- Email Unsubscribe & Marketing
- Venue Menu & Floor Actions
- Recipe List Queries
- Ingredient Price History Indexes
- Login & Register Pages
- Legal Documents
- Checklist Runs Migration
- Cook Recipes Page
- Combobox & Dropdowns
- Low Stock Alert SQL
- Checklist Triggers
- Public Reservations Page
- Offline Cache Seeder
- Premium Lock UI
- Shift Templates & Schedule Math
- Normativi Export
- Allergen Matrix Export
- Dashboard Tabla Loader
- Batch Scaler
- PWA Icon Generator
- Admin Audit Log & CSV
- Excel Ingredient Import
- Root Layout & Auth Routes
- 3D Floor Plan
- Stripe Billing & Admin RPCs
- Initial Schema
- Admin Ops SQL
- Legal Consent & App Layout
- Manage Subscription
- Checkout Flow
- Entitlements Edge Function
- Admin System Overview
- Entitlements API & Rate Limit
- Public Schedule Share
- Daily Brief Widget
- Next Config & Dev Deps
- Offline IndexedDB Sync
- Plan Limit Enforcement
- POS CSV Aggregation
- Food Cost Alerts Schemas
- Billing Plans & Tiers
- Runtime Dependencies
- Admin Nav & Roles
- Waste Export & Math
- Shift Checklist Pages
- Paddle Transaction API
- Billing Entitlements SQL
- Reservations & Google SQL
- Account Deletion API
- Batch Scaler Page & DB Types
- Plan Limits SQL
- Support Tickets SQL
- Admin MFA & Step-Up
- Route Error Boundaries
- FAQ & Refund Options
- Offline Checklist Sync
- Paddle Webhook & Portal
- HACCP Workspace & Empty States
- Bottom Nav & Tutorial Page
- Kako Poceti Page
- Schedule Report Export
- Food Cost Calculator Core
- POS Import SQL
- Sidebar & Logo Mark
- Support Actions & Admin Guard
- Schedule Server Actions
- Schedule SQL
- Public Share & RLS SQL
- Service Worker & Sign-out
- Route Loading States
- Landing Hero
- Schedule Team View
- Plan-Aware Create Actions
- Admin Search
- Admin Stats
- Billing SQL & Paddle Checkout
- Workspace Invite Triggers
- Admin MRR & Plans
- Forgot Password & 2FA Pages
- Calendar Picker
- Normativi Calc & XLSX
- Repo Scripts & Secret Check
- TypeScript Config
- Paddle Cancel & Change Plan
- Tutorial Guide
- Reservations Panel
- App Shell
- Session Policy & Cookies
- Kitchen Data Export
- HACCP Limits & PDF
- Stolovi Page & Tabs
- Marketing Layout & Pricing
- POS Import Schemas
- POS XLSX Parser
- Skeleton Loaders
- OpenGraph Image
- Checklist Template Sheet
- Public Settings & Autoconfirm
- Dashboard Today
- Public Schedule Payload
- NPM Scripts
- Postgres Index & RLS Rules
- Recipe Detail & Offline
- Sentry & Instrumentation
- Food Cost Alert Formatting
- usePlan Hook
- PWA Icon Version Check
- CSP Report Endpoint
- Offline Role Guard
- POS Column Detection
- Paddle Billing SQL
- Venue Food Cost Target SQL
- POS Parse Route
- Settings Nav
- Supabase Skill Docs
- PDF Exports
- POS Recipe Matching
- Purchase Order List
- Command Palette
- PWA Manifest
- Stock SQL
- Waste SQL
- Cook Price Isolation SQL
- Skladiste Offline Page
- Kitchen CSV Files
- Waste Schemas
- Team/Business Plans SQL
- Reservation Emails
- Order Quantity Math
- Legal Consents SQL
- Food Cost Alerts SQL
- Analytics Consent
- PWA Install Hint
- Design Guide Docs
- Ad Script & Admin Docs
- ESLint Config
- POS Date Parsing
- Security Review
- Manual Entitlements SQL
- Admin Insight SQL
- Stolovi Plan Doc
- Workspace Store
- Deploy & Edge Function Docs
- Shift Checklist Items SQL
- Normativi i18n & States
- App Settings SQL
- Stripe Events SQL
- Workspaces Schema
- Subscriptions SQL
- Postgres Locking Rules
- Admin Root Layout
- Offline Sync Trigger
- Stock Alert Classification
- Shift Timer Alerts
- Postgres Connection Rules
- Legal Company Config
- pnpm Overrides
- Postgres Schema Rules
- Agent & Security Rules
- Changelog
- Recipe Cost Ad Image
- Calc README
- Magacin Landing Image
- Nabavka Landing Image
- Pileca Supa Landing Image
- Recipe Portion Landing Image
- Trebovanje Landing Image
- Billing Lock RPC
- Auth Rate Limits SQL
- Postgres JSONB & FTS Rules
- Postgres Rule Templates
- Fudcost Logo SVG
- Supplier Invoice Ad Image
- Snicla Ad Image
- Fudcost Icon Ad Image
- Icon v3 SVG
- Shift & Checklist Landing Image
- Postgres Batch & N+1 Rules
- Postgres Pagination Rules
- MCP Config
- PostCSS Config
- PWA PNG Icons
- Ingredients Landing Image
- Ruixen Logos
- Serwist Types
- Dashboard Placeholder
- Magacin Placeholder
- Trebovanje Placeholder
- Recipe Landing Image
- Shift Landing Image
- Grok Best Practices
- Grok Security Checklist

## God Nodes (most connected - your core abstractions)
1. `cn()` - 296 edges
2. `react` - 224 edges
3. `next` - 201 edges
4. `sr` - 175 edges
5. `PrimaryButton()` - 160 edges
6. `lucide-react` - 146 edges
7. `actionData()` - 121 edges
8. `actionError()` - 118 edges
9. `parseActionInput()` - 114 edges
10. `createClient` - 109 edges

## Surprising Connections (you probably didn't know these)
- `Resend reservation emails` --semantically_similar_to--> `Resend email`  [INFERRED] [semantically similar]
  docs/stolovi-plan.md → README.md
- `AdminOverviewPage()` --indirect_call--> `intervalFromPriceId()`  [INFERRED]
  app/(admin)/admin/(panel)/page.tsx → lib/admin/interval.ts
- `Error()` --calls--> `RouteError()`  [EXTRACTED]
  app/(app)/normativi/error.tsx → components/ui/RouteError.tsx
- `NormativiLoading()` --calls--> `WorkspaceSkeleton()`  [EXTRACTED]
  app/(app)/normativi/loading.tsx → components/ui/RouteStates.tsx
- `loadRecipes()` --indirect_call--> `toSaleRecipe()`  [INFERRED]
  app/(app)/skladiste/page.tsx → lib/stock/saleFoodCost.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Postgres connection management rules** — _claude_skills_supabase_postgres_best_practices_references_conn_pooling, _claude_skills_supabase_postgres_best_practices_references_conn_limits, _claude_skills_supabase_postgres_best_practices_references_conn_idle_timeout, _claude_skills_supabase_postgres_best_practices_references_conn_prepared_statements [EXTRACTED 1.00]
- **Postgres concurrency and locking rules** — _claude_skills_supabase_postgres_best_practices_references_lock_advisory, _claude_skills_supabase_postgres_best_practices_references_lock_deadlock_prevention, _claude_skills_supabase_postgres_best_practices_references_lock_short_transactions, _claude_skills_supabase_postgres_best_practices_references_lock_skip_locked [EXTRACTED 1.00]
- **Postgres indexing strategy guides** — _claude_skills_supabase_postgres_best_practices_references_query_missing_indexes, _claude_skills_supabase_postgres_best_practices_references_query_composite_indexes, _claude_skills_supabase_postgres_best_practices_references_query_covering_indexes, _claude_skills_supabase_postgres_best_practices_references_query_partial_indexes, _claude_skills_supabase_postgres_best_practices_references_query_index_types, _claude_skills_supabase_postgres_best_practices_references_schema_foreign_key_indexes [INFERRED 0.85]
- **Supabase RLS and privilege security guides** — _claude_skills_supabase_postgres_best_practices_references_security_rls_basics, _claude_skills_supabase_postgres_best_practices_references_security_rls_performance, _claude_skills_supabase_postgres_best_practices_references_security_privileges [INFERRED 0.85]
- **Supabase skill documentation set** — claude_skills_supabase_skill_supabase_skill, claude_skills_supabase_references_skill_feedback, claude_skills_supabase_assets_feedback_issue_template, claude_skills_supabase_changelog [EXTRACTED 0.95]
- **Calculation precision and validity rules** — lib_calc_readme_waste_effective_price, lib_calc_readme_rounding_policy, lib_calc_readme_unit_families [EXTRACTED 1.00]
- **Plan-based feature gating (entitlements, Paddle, DB triggers)** — readme_plans_entitlements, lib_plan_entitlements, readme_paddle, docs_stolovi_plan_pro_gate [INFERRED 0.85]
- **Fudcost ad creative pipeline** — docs_marketing_fudcost_reklama_scenario_i_promptovi_shot_sequence, docs_marketing_fudcost_reklama_scenario_i_promptovi_narration, docs_marketing_fudcost_reklama_scenario_i_promptovi_ai_prompts [EXTRACTED 1.00]

## Communities (252 total, 40 thin omitted)

### Community 0 - "Stock Workspace & History"
Cohesion: 0.03
Nodes (124): HistorySheet(), HistorySheetProps, typeLabel(), typeVariant(), InventoryModal(), handleSave(), InventoryModalProps, hasInvalidPrice() (+116 more)

### Community 1 - "Admin Account Actions"
Cohesion: 0.04
Nodes (130): AccountActions(), DURATIONS, errorOf(), InlineReasonAction(), ManualPlanForm(), submit(), NoteForm(), PLANS (+122 more)

### Community 2 - "Auth Layouts & UI Controls"
Cohesion: 0.04
Nodes (73): metadata, metadata, metadata, metadata, metadata, metadata, metadata, ConfirmedSubscription (+65 more)

### Community 3 - "Admin Audit SQL Schema"
Cohesion: 0.02
Nodes (59): admin_audit_log_action_idx, admin_audit_log_actor_idx, admin_audit_log_no_truncate, admin_audit_log_no_update, admin_audit_log_occurred_at_idx, admin_notes_account_idx, billing_archive.legacy_customers, billing_archive.legacy_subscriptions (+51 more)

### Community 4 - "Feature Pages (Allergens, Normativi, Reviews)"
Cohesion: 0.04
Nodes (79): AllergensPage(), metadata, day, AllergenMenu(), SpotlightGroup(), defaultSelection(), formatPeriod(), isoValid() (+71 more)

### Community 5 - "Recipes Workspace & DataTable"
Cohesion: 0.04
Nodes (74): CreatedRecipeSummary, CreateRecipeSheet(), handleClose(), onSubmit(), reset(), DeleteIngredientButton(), confirmDelete(), dashboardRowClass (+66 more)

### Community 6 - "Google Reviews Integration"
Cohesion: 0.05
Nodes (73): dynamic, GET(), runtime, dynamic, GET(), runtime, first(), metadata (+65 more)

### Community 7 - "Ingredient Creation & Food Cost Calc"
Cohesion: 0.05
Nodes (68): CreateIngredientSheet(), focusField(), handleClose(), onSubmit(), reset(), touch(), CreateIngredientSheetProps, IngredientPricePreview() (+60 more)

### Community 8 - "Export Routes & Waste Actions"
Cohesion: 0.06
Nodes (60): dynamic, GET(), runtime, dynamic, GET(), runtime, dynamic, GET() (+52 more)

### Community 9 - "POS & Excel Import UI"
Cohesion: 0.05
Nodes (61): loadRecipes(), loadStock(), PosImportPage(), UvozProps, UvozTabs(), VenueRow, PosImportAside(), PosImportAsideProps (+53 more)

### Community 10 - "Support Tickets"
Cohesion: 0.06
Nodes (63): AdminTicketsPage(), statuses, SupportPage(), groupMessages(), initials(), Props, senderLabel(), SenderLink() (+55 more)

### Community 11 - "Purchase Orders & Versioned Update"
Cohesion: 0.06
Nodes (65): PATCH(), requestSchema, PurchaseOrderDetailClient(), copyText(), receive(), newDraft(), send(), makeOrders() (+57 more)

### Community 12 - "Schedule/Checklist RLS Migrations"
Cohesion: 0.04
Nodes (53): public.schedule_scope(), idx_checklist_runs_user_id_updated_at, idx_checklist_templates_venue_id_updated_at, idx_ingredients_venue_id_updated_at, idx_recipes_venue_id_updated_at, idx_schedule_copy_undos_location_id, idx_schedule_employees_location_id, idx_schedule_notifications_employee_id (+45 more)

### Community 13 - "Workspace Permissions & Settings"
Cohesion: 0.06
Nodes (58): dynamic, GET(), runtime, SettingsIndexPage(), TeamSettingsPage(), initials(), TeamSettingsClient(), ALL_ACTIONS (+50 more)

### Community 14 - "Admin Banners & Campaigns"
Cohesion: 0.10
Nodes (50): AdminAdminsPage(), AdminCampaignsPage(), maxDuration, AdminBannersPage(), AdminMaintenancePage(), AdminOverviewPage(), Chart(), AdminAccessPage() (+42 more)

### Community 15 - "Marketing Landing Page"
Cohesion: 0.07
Nodes (44): dynamic, MarketingPage(), metadata, NAV_ROUTES, AfterApp(), BeforePaper(), LandingCompare(), rows (+36 more)

### Community 16 - "Account Settings & Security"
Cohesion: 0.08
Nodes (38): MyAccountPage(), SettingsDangerPage(), BillingPage(), queueAccountDeletionNotice(), DeleteAccountButton(), confirmDelete(), SignOutButton(), CancelSubscription() (+30 more)

### Community 17 - "Auth Actions & Callback"
Cohesion: 0.08
Nodes (44): ensureVenueForUser(), GET(), metadata, ResetPasswordPage(), onSubmit(), ResetPasswordForm(), onSubmit(), getRequestGate (+36 more)

### Community 18 - "Alert & Stock Indexes"
Cohesion: 0.06
Nodes (55): alerts_active_kind_subject_uidx, alerts_workspace_created_at_idx, alerts_workspace_unread_idx, idx_stock_levels_venue_id_updated_at, idx_stock_moves_user_id, idx_stock_moves_venue_id_ingredient_id_created_at, idx_venues_owner_id_created_at, idx_venues_owner_id_updated_at (+47 more)

### Community 19 - "Toasts, Sheets & MFA UI"
Cohesion: 0.06
Nodes (40): OfflineFallbackPage(), Factor, item, list, DashboardPreviewCard(), FirstRunChecklistProps, FreeLimitSheet(), messageForCode() (+32 more)

### Community 20 - "Admin Accounts Loader"
Cohesion: 0.06
Nodes (49): AdminAccountsPage(), Drawer(), hrefWith(), LoginHistory(), pick(), PLAN_FILTERS, Search, SOURCE_FILTERS (+41 more)

### Community 21 - "List Prices & Plan Cards"
Cohesion: 0.08
Nodes (42): ctaHref(), ctaLabel(), ListPricePlans(), COMPARE_PLANS, COMPARE_TABLE_GROUPS, LABELS, PlanCompare(), PremiumPage() (+34 more)

### Community 22 - "Tenant Isolation & Membership"
Cohesion: 0.05
Nodes (23): public.handle_new_user(), public.is_member(), public.workspace_member_seat_count(), public.workspace_members_guard_last_owner(), workspace_members_guard_last_owner, public.accept_workspace_invite(), public.lookup_workspace_invite(), public.accept_workspace_invite() (+15 more)

### Community 23 - "Admin Invites & Pilot Access SQL"
Cohesion: 0.06
Nodes (39): public.pilot_access, public.subscriptions, subscriptions_set_updated_at, subscriptions_user_id_idx, public.admin_list_admins(), haccp_entries_before_insert, haccp_entries_no_update, haccp_entries_workspace_created_idx (+31 more)

### Community 24 - "Schedule & Digest Indexes"
Cohesion: 0.06
Nodes (49): digest_runs_workspace_id_idx, idx_schedule_assignments_location_id_employee_id, idx_schedule_copy_undos_location_id, idx_schedule_employees_location_id, idx_schedule_employees_user_id, idx_schedule_notifications_employee_id, idx_schedule_publications_location_id_published_at, idx_schedule_publications_published_by (+41 more)

### Community 25 - "Schedule Page"
Cohesion: 0.09
Nodes (40): LockedPreview(), SchedulePage(), SchedulePageProps, belgradeDay, MyShiftsEmpty(), ScheduleLegend(), ScheduleHero(), SchedulePage() (+32 more)

### Community 26 - "Versioned Domain Updates"
Cohesion: 0.04
Nodes (46): Patches, Rows, VersionedIngredient, VersionedRecipe, checklistItemSchema, ChecklistRunInsertInput, checklistRunInsertSchema, ChecklistRunStatusInput (+38 more)

### Community 27 - "Premium Guards & Cost Functions"
Cohesion: 0.05
Nodes (25): public.check_food_cost_alert(), public.mark_alert_read(), public.adjust_stock(), public.get_entitlements(), public.mark_purchase_order_sent(), public.receive_purchase_order(), public.revert_purchase_order_sent(), purchase_order_items_ingredient_id_idx (+17 more)

### Community 28 - "CSP, Middleware & Admin Invite"
Cohesion: 0.07
Nodes (35): AdminInvitePage(), AcceptInvite(), ADMIN_INVITE_PATH, isAdminInviteToken(), authOrigin(), isOwnDeploymentOrigin(), isHtmlNavigation(), buildCsp() (+27 more)

### Community 29 - "Floor Plan Editor"
Cohesion: 0.08
Nodes (44): AREA_KINDS, Draft, FloorPlanEditor(), addItem(), addTable(), move(), onPieceKeyDown(), onPiecePointerDown() (+36 more)

### Community 30 - "Daily Brief & Variance"
Cohesion: 0.07
Nodes (39): BRIEF_REVENUE_DROP_PCT, BRIEF_STOCK_WARN, BRIEF_TOP_DISHES, BRIEF_WASTE_WARN_SHARE, briefAddDays(), BriefDish, BriefSales, briefSales() (+31 more)

### Community 31 - "Page Intro Animations"
Cohesion: 0.08
Nodes (43): alreadySeen(), BookScene(), ClocheScene(), Counter(), Door(), DROPS, ease, FridgeInterior() (+35 more)

### Community 32 - "Dashboard Client & First Run"
Cohesion: 0.10
Nodes (42): AttentionList(), AttentionRow, attentionRow(), attentionRows(), AttentionWithRecipes(), AvgPortionKpi(), axisMoney(), Card() (+34 more)

### Community 33 - "Schedule Grid Editor"
Cohesion: 0.08
Nodes (41): assignmentDescription(), CellWarning, EditorPopover(), employeeInitials(), Overlay, SaveShift, ScheduleEditor(), statusCodes (+33 more)

### Community 34 - "App Page Routes"
Cohesion: 0.13
Nodes (31): DashboardPage(), IngredientsPage(), NormativiPage(), WastePage(), fmtDay(), PurchaseOrderDetailPage(), ScalerIndex(), formatPct() (+23 more)

### Community 35 - "Trebovanje Requisitions"
Cohesion: 0.09
Nodes (35): Error(), TrebovanjePage(), ShiftShortage, trebovanjeSr, loadShiftShortages(), mapShortages(), ServerClient, buildShoppingList() (+27 more)

### Community 36 - "CI Workflow"
Cohesion: 0.06
Nodes (42): name, permissions, runs-on, steps, name, runs-on, steps, NEXT_PUBLIC_SITE_URL (+34 more)

### Community 37 - "Plan Compare & Entitlements"
Cohesion: 0.09
Nodes (30): AccountPricingPage(), metadata, AccountPremium(), recommendedPlan(), PremiumPlanCard, PremiumPlans(), PlanUsageCard(), meterTone() (+22 more)

### Community 38 - "Suppliers & Allergens Schema"
Cohesion: 0.08
Nodes (29): public.get_entitlements(), public.ingredient_allergens, public.set_ingredient_allergens(), public.published_recipe_allergens(), public.refresh_recipe_cost_snapshot(), public.restock_ingredient(), ingredients_workspace_supplier_id_idx, public.order_counters (+21 more)

### Community 39 - "Admin Panel Core SQL"
Cohesion: 0.07
Nodes (25): account_suspensions_member_ids_gin, account_suspensions_one_active, admin_audit_log_action_idx, admin_audit_log_actor_idx, admin_audit_log_no_truncate, admin_audit_log_no_update, admin_audit_log_occurred_at_idx, admin_banners_live_idx (+17 more)

### Community 40 - "Email Unsubscribe & Marketing"
Cohesion: 0.10
Nodes (30): dynamic, GET(), invalid(), page(), POST(), runtime, RFC-8058, userFrom() (+22 more)

### Community 41 - "Venue Menu & Floor Actions"
Cohesion: 0.08
Nodes (35): Row, availableSchema, itemSchema, menuSchema, minutesSchema, Rpc, saveSchema, side (+27 more)

### Community 42 - "Recipe List Queries"
Cohesion: 0.08
Nodes (36): PlanBootstrapProps, getRecipeFoodCost(), PlanQueryResult, queryKeys, clampPageIndex(), clampRecipePageSize(), DEFAULT_SORT, escapeIlikePattern() (+28 more)

### Community 43 - "Ingredient Price History Indexes"
Cohesion: 0.06
Nodes (40): idx_ingredients_venue_id_updated_at, ingredient_price_history_enforce_plan, ingredient_price_history_ingredient_id_idx, ingredient_price_history_recorded_at_idx, ingredient_price_history_set_workspace, ingredient_price_history_workspace_id_idx, ingredients_log_price_change, ingredients_venue_id_idx (+32 more)

### Community 44 - "Login & Register Pages"
Cohesion: 0.12
Nodes (28): firstParam(), LoginPage(), metadata, firstParam(), metadata, RegisterPage(), AccountDeletionNotice(), AuthDivider() (+20 more)

### Community 45 - "Legal Documents"
Cohesion: 0.09
Nodes (30): metadata, RefundPolicyPage(), metadata, TermsOfUsePage(), metadata, PrivacyPolicyPage(), lastModifiedFor(), LEGAL_PATHS (+22 more)

### Community 46 - "Checklist Runs Migration"
Cohesion: 0.08
Nodes (29): checklist_runs_one_active_per_user_template, checklist_runs_set_updated_at, checklist_runs_template_id_idx, checklist_runs_user_id_idx, checklist_runs_venue_id_idx, checklist_templates_enforce_free_limit, public.checklist_runs, public.enforce_free_limit() (+21 more)

### Community 47 - "Cook Recipes Page"
Cohesion: 0.12
Nodes (31): CookRecipesPage(), loadFirstVenue(), RecipesPage(), VenueTargetRow, CookRecipeDetail(), quantityLabel(), SCALER_UNITS, CookRecipes() (+23 more)

### Community 48 - "Combobox & Dropdowns"
Cohesion: 0.10
Nodes (34): Combobox(), choose(), handleKeyDown(), hide(), move(), show(), ComboboxOption, ComboboxProps (+26 more)

### Community 49 - "Low Stock Alert SQL"
Cohesion: 0.09
Nodes (26): public.check_low_stock_alert(), public.add_waste_correction(), public.add_waste_entry(), public.get_entitlements(), public.waste_report(), public.waste_report_summary(), public.add_waste_entry(), public.recipe_cost_snapshot (+18 more)

### Community 50 - "Checklist Triggers"
Cohesion: 0.06
Nodes (38): checklist_runs_set_updated_at, checklist_runs_set_workspace, checklist_templates_enforce_free_limit, checklist_templates_set_updated_at, checklist_templates_set_workspace, checklist_templates_venue_id_idx, checklist_templates_workspace_id_idx, checklist_templates_workspace_id_name_idx (+30 more)

### Community 51 - "Public Reservations Page"
Cohesion: 0.10
Nodes (31): dynamic, metadata, RezervacijePage(), serif, FloorPlan3D, freeLabel(), guestsLabel(), price() (+23 more)

### Community 52 - "Offline Cache Seeder"
Cohesion: 0.17
Nodes (35): fingerprint(), OfflineCacheSeeder(), OfflineCacheSeederProps, ensureOfflinePool(), CachedTemplate, CachedTemplateSummary, enforceUserKeyLimit(), getCachedChecklistTemplate() (+27 more)

### Community 53 - "Premium Lock UI"
Cohesion: 0.09
Nodes (29): LockChip(), LockChipProps, LockPanel(), LockPanelProps, PremiumLockProps, qtyFormat, ShiftChecklistProps, WakeLockSentinelLike (+21 more)

### Community 54 - "Shift Templates & Schedule Math"
Cohesion: 0.10
Nodes (31): sameTimes(), ShiftTemplatesSheet(), TemplateTimes, timeOptions, assignmentHours(), defaultShiftTimes, formatShiftTime(), getMonthlyReport() (+23 more)

### Community 55 - "Normativi Export"
Cohesion: 0.09
Nodes (30): dynamic, GET(), parseIncludeSales(), parseRecipeIds(), runtime, NormRecipeInput, loadNormativiBundle(), loadNormativiRecipes() (+22 more)

### Community 56 - "Allergen Matrix Export"
Cohesion: 0.08
Nodes (30): dynamic, GET(), parseRecipesParam(), runtime, ALLERGEN_CODES, ALLERGEN_PRESENCE, AllergenCode, AllergenPresence (+22 more)

### Community 57 - "Dashboard Tabla Loader"
Cohesion: 0.12
Nodes (33): RecipePreview, belgradeTodayLabel(), greetingForHour(), greetingHourFormatter, loadDashboard(), loadOrders(), loadPriceChanges(), loadRecipeCosts() (+25 more)

### Community 58 - "Batch Scaler"
Cohesion: 0.09
Nodes (27): BatchScaler(), formatFactor(), buildShoppingList(), calculateBatchScale(), calculateOvenCapacity(), clampServings(), DisplayQuantity, formatScaledQuantity() (+19 more)

### Community 59 - "PWA Icon Generator"
Cohesion: 0.07
Nodes (27): accent, arcPoints(), assertSingleVersion(), background, chunk(), configPath, crc32(), CRC_TABLE (+19 more)

### Community 60 - "Admin Audit Log & CSV"
Cohesion: 0.12
Nodes (27): dynamic, GET(), AdminAuditPage(), dynamic, GET(), notFound(), PLAN_FILTERS, single() (+19 more)

### Community 61 - "Excel Ingredient Import"
Cohesion: 0.11
Nodes (30): dynamic, json(), POST(), runtime, detectImportColumns(), EXCEL_IMPORT_MAX_BYTES, EXCEL_IMPORT_MAX_ROWS, ExistingIngredient (+22 more)

### Community 62 - "Root Layout & Auth Routes"
Cohesion: 0.09
Nodes (28): inter, metadata, RootLayout(), siteUrl, softwareSchema, viewport, robots(), StandaloneFooter() (+20 more)

### Community 63 - "3D Floor Plan"
Cohesion: 0.09
Nodes (31): CAMERA_END, CAMERA_START, CameraRig(), Chair(), easeOutBack(), FLOOR_PLANE, FloorPlan3D(), geo (+23 more)

### Community 64 - "Stripe Billing & Admin RPCs"
Cohesion: 0.07
Nodes (11): profiles_stripe_customer_id_key, public.stripe_webhook_events, public.schedule_rank(), public.admin_actor_name(), profiles_created_at_idx, public.admin_add_note(), public.admin_end_banner(), public.admin_grant_manual() (+3 more)

### Community 65 - "Initial Schema"
Cohesion: 0.14
Nodes (32): checklist_templates_set_updated_at, checklist_templates_venue_id_idx, ingredient_price_history_ingredient_id_idx, ingredient_price_history_recorded_at_idx, ingredients_enforce_free_limit, ingredients_log_price_change, ingredients_set_updated_at, ingredients_venue_id_idx (+24 more)

### Community 66 - "Admin Ops SQL"
Cohesion: 0.08
Nodes (20): admin_alert_log_pending_idx, login_events_admin_new_ip_idx, login_events_occurred_idx, login_events_session_uidx, login_events_user_idx, public.admin_alert_log, public.admin_alert_runs, public.admin_bulk_targets() (+12 more)

### Community 67 - "Legal Consent & App Layout"
Cohesion: 0.11
Nodes (25): AppLayout(), metadata, LegalConsentPage(), metadata, LegalConsentForm(), submit(), AppBanners(), ProtectedAppShell() (+17 more)

### Community 68 - "Manage Subscription"
Cohesion: 0.11
Nodes (28): ManagePremiumPage(), metadata, BillingPlanCard(), BillingPortalCard(), ActionFeedback(), BillingAction, cancellationResult, changeResult (+20 more)

### Community 69 - "Checkout Flow"
Cohesion: 0.13
Nodes (24): createCheckoutSession(), CheckoutPage(), metadata, requireCheckoutUser(), CheckoutButton(), handleClick(), PaddleCheckout(), AppBanner (+16 more)

### Community 70 - "Entitlements Edge Function"
Cohesion: 0.09
Nodes (27): Entitlements, features, featureSchema, Limit, limitSchema, nullableLimit, grantPlan(), isActiveManualGrant() (+19 more)

### Community 71 - "Admin System Overview"
Cohesion: 0.12
Nodes (20): AccountInsight(), AdminSystemPage(), BUCKET_LABEL, dynamic, Kv(), LEVEL_BADGE, PaddleFailuresCard(), Status() (+12 more)

### Community 72 - "Entitlements API & Rate Limit"
Cohesion: 0.13
Nodes (26): GET(), handle(), POST(), runtime, PaymentSuccessPage(), readConfirmation(), applyPaddleSubscriptionEvent(), ApplyResult (+18 more)

### Community 73 - "Public Schedule Share"
Cohesion: 0.14
Nodes (20): dynamic, metadata, PublicSchedulePage(), SchedulePreview(), ScheduleShare(), saveImage(), ScheduleShareProps, APP_DESCRIPTION (+12 more)

### Community 74 - "Daily Brief Widget"
Cohesion: 0.14
Nodes (27): Block(), BriefBody(), BriefFallback(), DailyBrief(), dayLabel(), Props, SalesBlock(), Shell() (+19 more)

### Community 75 - "Next Config & Dev Deps"
Cohesion: 0.09
Nodes (30): config(), devDependencies, eslint@^9.28.0, eslint-config-next@^15.5.29, @next/bundle-analyzer@^16.4.6, secretlint@^14.1.0, @secretlint/secretlint-rule-pattern@^13.1.0, tailwindcss@^4.1.8 (+22 more)

### Community 76 - "Offline IndexedDB Sync"
Cohesion: 0.14
Nodes (28): refresh(), ChecklistItemDeltaPayload, ChecklistRunStart, clearDeadLetters(), clearSyncQueue(), commit(), DEAD_LETTERS_CHANGED, DeadLetterOp (+20 more)

### Community 77 - "Plan Limit Enforcement"
Cohesion: 0.13
Nodes (25): openRestock(), openStockLimit(), EnforceFail, enforceIngredientLimit(), EnforceOk, enforcePriceHistoryAccess(), enforceRecipeLimit(), EnforceResult (+17 more)

### Community 78 - "POS CSV Aggregation"
Cohesion: 0.14
Nodes (24): RFC-4180, Acc, aggregatePosTable(), AggregateResult, roundMoney(), roundQty(), detectDelimiter(), firstLogicalLine() (+16 more)

### Community 79 - "Food Cost Alerts Schemas"
Cohesion: 0.10
Nodes (25): alertIdSchema, MarkAlertReadInput, markAlertReadSchema, TargetFoodCostPct, targetFoodCostPctSchema, updateRecipeFoodCostTargetSchema, updateRecipeSellingPriceNetSchema, foodCostPercentFromPrices() (+17 more)

### Community 80 - "Billing Plans & Tiers"
Cohesion: 0.13
Nodes (23): CheckoutInterval, startCheckout(), entitlementPlanId(), planDetails(), planFromPriceId(), PlanPrice, priceIdFor(), PricingPlan (+15 more)

### Community 81 - "Runtime Dependencies"
Cohesion: 0.07
Nodes (30): dependencies, framer-motion@^12.15.0, idb-keyval@^6.3.0, lucide-react@^0.511.0, next@^15.5.29, @number-flow/react@^0.6.2, @paddle/paddle-js@^1.6.6, @paddle/paddle-node-sdk@^3.12.0 (+22 more)

### Community 82 - "Admin Nav & Roles"
Cohesion: 0.15
Nodes (23): AdminPanelLayout(), AdminIconName, AdminLogo(), ICONS, AdminBottomNav(), AdminSideNav(), isCurrent(), NavItem (+15 more)

### Community 83 - "Waste Export & Math"
Cohesion: 0.15
Nodes (22): dynamic, featureForFormat(), GET(), runtime, buildWasteCsv(), escapeCsv(), HEADERS, WasteExportRow (+14 more)

### Community 84 - "Shift Checklist Pages"
Cohesion: 0.12
Nodes (23): ShiftIndex(), ShiftChecklistPage(), ShiftPageProps, checklistItemsSchema, ShiftChecklistItemState, shiftChecklistItemStateListSchema, parseCheckedItemIds(), parseChecklistItems() (+15 more)

### Community 85 - "Paddle Transaction API"
Cohesion: 0.13
Nodes (22): inputSchema, POST(), runtime, hasPremium(), CheckoutResult, createCheckoutTransaction(), PaddleCustomer, cancelCustomerBilling() (+14 more)

### Community 86 - "Billing Entitlements SQL"
Cohesion: 0.08
Nodes (13): public.billing_entitlement_row(), public.billing_entitlement_row(), public.get_entitlements(), public.billing_entitlement_row(), public.admin_account_status(), subscriptions_status_plan_price_idx, admin_audit_log_occurred_actor_idx, subscriptions_canceled_at_idx (+5 more)

### Community 87 - "Reservations & Google SQL"
Cohesion: 0.14
Nodes (17): public.google_connections, public.google_reviews, public.floor_tables, public.save_floor_tables(), public.floor_plans, public.create_table_reservation(), public.public_reservation_venue(), public.public_reservation_venues() (+9 more)

### Community 88 - "Account Deletion API"
Cohesion: 0.11
Nodes (18): confirmation, failure(), POST(), runtime, sessionClaims, verifiedTokenSessionId(), confirmationSchema, sessionSchema (+10 more)

### Community 89 - "Batch Scaler Page & DB Types"
Cohesion: 0.09
Nodes (25): BatchScalerPage(), parseBaseTimeMinutes(), parseIngredientMeta(), ScalerPageProps, toScalerUnit(), BatchScalerIngredient, defaultPackageSize(), ScalerUnit (+17 more)

### Community 90 - "Plan Limits SQL"
Cohesion: 0.11
Nodes (19): checklist_templates_enforce_free_limit, ingredient_price_history_enforce_plan, ingredients_enforce_free_limit, public.effective_owner_plan(), public.enforce_free_limit(), public.enforce_price_history_plan(), public.enforce_stock_item_limit(), public.log_ingredient_price_change() (+11 more)

### Community 91 - "Support Tickets SQL"
Cohesion: 0.12
Nodes (15): public.support_ticket_admin_get(), public.support_ticket_admin_list(), public.support_ticket_messages, public.support_ticket_unread_count(), public.support_tickets, support_ticket_messages_thread_idx, support_ticket_messages_unread_idx, support_tickets_recent_idx (+7 more)

### Community 92 - "Admin MFA & Step-Up"
Cohesion: 0.16
Nodes (21): AdminMfaPage(), MfaSetup(), startEnroll(), verify(), Mode, Runner, StepUpContext, StepUpProvider() (+13 more)

### Community 93 - "Route Error Boundaries"
Cohesion: 0.15
Nodes (13): Error(), Error(), Error(), Error(), Error(), Error(), Error(), Error() (+5 more)

### Community 94 - "FAQ & Refund Options"
Cohesion: 0.10
Nodes (21): categories, dynamic, faqData, FaqPage(), metadata, PublicLegalLayout(), FAQ_CATEGORIES, FAQ_ITEMS (+13 more)

### Community 95 - "Offline Checklist Sync"
Cohesion: 0.16
Nodes (22): groupItems(), initials(), ShiftChecklist(), getChecklistRunAlias(), ChecklistSyncOp, Client, completeChecklistRun(), createChecklistRun() (+14 more)

### Community 96 - "Paddle Webhook & Portal"
Cohesion: 0.13
Nodes (20): POST(), runtime, clearFailure(), envelope, FailureInfo, lifecycleEvents, LooseRpc, looseRpc() (+12 more)

### Community 97 - "HACCP Workspace & Empty States"
Cohesion: 0.16
Nodes (20): HaccpPage(), NotFound(), NotFound(), CCP_ICON, dayFormat, entryAlert(), formatTemp(), HaccpHero() (+12 more)

### Community 98 - "Bottom Nav & Tutorial Page"
Cohesion: 0.20
Nodes (20): metadata, TutorialPage(), BottomNav(), activeNavKey(), BOTTOM_NAV_COOK, BOTTOM_NAV_SEF, bottomNavRoutes(), isCookRole() (+12 more)

### Community 99 - "Kako Poceti Page"
Cohesion: 0.13
Nodes (18): dynamic, KakoPocetiPage(), metadata, pad(), STEP_ICONS, metadata, WelcomePage(), ctaClass (+10 more)

### Community 100 - "Schedule Report Export"
Cohesion: 0.13
Nodes (21): Hours(), exportHeaders, headers, monthFormatter, ReportCells(), ReportTotals, ScheduleReport(), printPdf() (+13 more)

### Community 101 - "Food Cost Calculator Core"
Cohesion: 0.12
Nodes (22): calculateFoodCost(), CalcUnit, FoodCostInput, FoodCostResult, grossPriceFromNet(), lineCost(), netPriceFromMode(), normalizeQuantity() (+14 more)

### Community 102 - "POS Import SQL"
Cohesion: 0.15
Nodes (21): pos_imports_applied_sha_uidx, pos_imports_set_workspace, pos_imports_venue_created_idx, pos_imports_workspace_created_idx, pos_item_mappings_recipe_id_idx, pos_item_mappings_set_updated_at, pos_item_mappings_set_workspace, pos_item_mappings_workspace_id_idx (+13 more)

### Community 103 - "Sidebar & Logo Mark"
Cohesion: 0.17
Nodes (18): LogoMark(), LogoMarkProps, brandMark, MobileTopBar(), formatBadge(), ActivePill(), Count(), MotionLink (+10 more)

### Community 104 - "Support Actions & Admin Guard"
Cohesion: 0.14
Nodes (20): AdminIdentity, ServerSupabase, AmrEntry, hasFreshMfa(), isAal2(), lastTotpAt(), MfaClaims, STEP_UP_MAX_AGE_SECONDS (+12 more)

### Community 105 - "Schedule Server Actions"
Cohesion: 0.13
Nodes (22): requireFeature(), loadScheduleReport(), mapScheduleRpcError(), ScheduleMutationData, ScheduleReportData, updateSchedule(), updateShiftTimes(), loadMonthlyReport() (+14 more)

### Community 106 - "Schedule SQL"
Cohesion: 0.19
Nodes (22): public.schedule_assignments, public.schedule_command(), public.schedule_copy_undos, public.schedule_employees, public.schedule_load(), public.schedule_locations, public.schedule_notifications, public.schedule_preview() (+14 more)

### Community 107 - "Public Share & RLS SQL"
Cohesion: 0.12
Nodes (15): public.is_venue_owner(), public.public_schedule_shares, public.schedule_public(), public.public_schedule_shares, public.schedule_preview(), public.schedule_public(), idx_schedule_share_links_location_id, schedule_locations_workspace_id_idx (+7 more)

### Community 108 - "Service Worker & Sign-out"
Cohesion: 0.13
Nodes (20): PUBLIC_DOCUMENT_PATHS, serwist, WorkerGlobalScope, handleSignOut(), confirm(), clearCacheStorage(), clearClientUserState(), clearUserIndexedDb() (+12 more)

### Community 109 - "Route Loading States"
Cohesion: 0.17
Nodes (12): HaccpLoading(), IngredientsLoading(), WasteLoading(), PurchaseOrdersLoading(), RecipesLoading(), Loading(), Loading(), StoloviLoading() (+4 more)

### Community 110 - "Landing Hero"
Cohesion: 0.15
Nodes (16): HeroRotatingWord(), LandingHero(), titleLead, titleWords, HOLD_MS, LivePortionTicket(), money, EXAMPLE (+8 more)

### Community 111 - "Schedule Team View"
Cohesion: 0.14
Nodes (19): displayRequestDate(), MySchedule(), myStatusLabels, myStatusTones, publishedDate, requestActions, requestLabels, RequestSheet() (+11 more)

### Community 112 - "Plan-Aware Create Actions"
Cohesion: 0.22
Nodes (20): CreatedIngredient, CreatedRecipe, CreatedTemplate, createIngredientAction(), createPriceHistoryAction(), createRecipeAction(), createTemplateAction(), mapInsertError() (+12 more)

### Community 113 - "Admin Search"
Cohesion: 0.18
Nodes (16): PaddleLink(), AdminSearch(), close(), go(), onKeyDown(), Kbd(), KbdGroup(), EMPTY_SEARCH (+8 more)

### Community 114 - "Admin Stats"
Cohesion: 0.20
Nodes (18): AdminStatsPage(), COLORS, Kpi(), LoginChart(), monthLabel(), MonthlyChart(), MONTHS, Row() (+10 more)

### Community 115 - "Billing SQL & Paddle Checkout"
Cohesion: 0.11
Nodes (11): public.get_entitlements(), public.get_entitlements(), billing_archive.legacy_customers, billing_archive.legacy_subscriptions, public.billing_entitlement_row(), public.get_entitlements(), public.workspace_members_guard_last_owner(), public.apply_paddle_subscription() (+3 more)

### Community 116 - "Workspace Invite Triggers"
Cohesion: 0.10
Nodes (21): on_auth_user_created, public.accept_workspace_invite(), public.admin_active_venue_count(), public.handle_new_user(), public.is_member(), public.lookup_workspace_invite(), public.set_schedule_location_workspace_from_owner(), public.set_venue_workspace_from_owner() (+13 more)

### Community 117 - "Admin MRR & Plans"
Cohesion: 0.23
Nodes (16): Lamp(), AdminPlansPage(), amountOf(), PLAN_META, intervalFromPriceId(), OverviewData, IntervalResolver, isPaidPlan() (+8 more)

### Community 118 - "Forgot Password & 2FA Pages"
Cohesion: 0.18
Nodes (13): ForgotPasswordPage(), metadata, metadata, MfaChallengePage(), LoginError(), Loading(), RegisterError(), Loading() (+5 more)

### Community 119 - "Calendar Picker"
Cohesion: 0.17
Nodes (19): save(), addMonths(), Calendar(), go(), handleKeyDown(), CalendarProps, DatePickerProps, formatDateSr() (+11 more)

### Community 120 - "Normativi Calc & XLSX"
Cohesion: 0.16
Nodes (17): buildNormLine(), buildNormRecipe(), displayUnit(), formatMoneyRsd(), formatNormNumber(), grossFromNet(), NormIngredientInput, NormLine (+9 more)

### Community 121 - "Repo Scripts & Secret Check"
Cohesion: 0.12
Nodes (11): bin, staged, dir, urls, dir, files, lines, next (+3 more)

### Community 122 - "TypeScript Config"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 123 - "Paddle Cancel & Change Plan"
Cohesion: 0.28
Nodes (14): cancellationSchema, POST(), changePlanSchema, POST(), requireManageableSubscription(), BillingConflict, changePaddlePlan(), isBillingLockUnavailable() (+6 more)

### Community 124 - "Tutorial Guide"
Cohesion: 0.18
Nodes (16): NavKey, fold(), readProgress(), TutorialGuide(), resetProgress(), toggleRead(), TutorialGuideProps, writeProgress() (+8 more)

### Community 125 - "Reservations Panel"
Cohesion: 0.13
Nodes (17): dayLabel(), Filter, FILTERS, Next, NEXT, ReservationRow(), ReservationsPanel(), run() (+9 more)

### Community 126 - "App Shell"
Cohesion: 0.19
Nodes (12): AppShell(), AppShellProps, PlanBootstrap(), PlanProvider(), StaffTicketUpdates(), useSupportTicketUpdates(), useSupportUnread(), TutorialPromo() (+4 more)

### Community 127 - "Session Policy & Cookies"
Cohesion: 0.28
Nodes (13): AmrEntry, decodeJwtPayload(), mfaPending(), REMEMBER_COOKIE, SESSION_MAX_AGE_S, sessionExpired(), sessionSignedInAt(), BrowserClient (+5 more)

### Community 128 - "Kitchen Data Export"
Cohesion: 0.16
Nodes (16): portionCost(), ExportFile, exportKitchenData(), isCalcUnit(), mapRecipeRow(), MIME_TYPES, RecipeSourceRow, safeFileName() (+8 more)

### Community 129 - "HACCP Limits & PDF"
Cohesion: 0.20
Nodes (15): wrapText(), addHaccpEntrySchema, buildHaccpPdf(), table(), FONT_PATH, HaccpPdfEntry, HaccpPdfInput, HACCP_CLEANING_AREAS (+7 more)

### Community 130 - "Stolovi Page & Tabs"
Cohesion: 0.18
Nodes (15): metadata, StoloviPage(), FloorHero(), FloorShell(), OwnerReservation, OwnerTable, STOLOVI_TABS, StoloviTab (+7 more)

### Community 131 - "Marketing Layout & Pricing"
Cohesion: 0.22
Nodes (12): MarketingLayout(), metadata, PricingPage(), PremiumOffer(), SiteFooter(), MarketingHeader(), Container(), Footer_03() (+4 more)

### Community 132 - "POS Import Schemas"
Cohesion: 0.12
Nodes (16): ApplyPosImportInput, applyPosImportLineSchema, applyPosImportRememberSchema, applyPosImportSchema, listPosImportsSchema, listPosMappingsSchema, portionsSchema, PosImportParseResponse (+8 more)

### Community 133 - "POS XLSX Parser"
Cohesion: 0.18
Nodes (11): cellToString(), isOleCompoundDocument(), parseXlsx(), PosImportXlsError, assertSafeXlsxArchive(), findEndOfCentralDirectory(), inflateRawAsync, Limits (+3 more)

### Community 134 - "Skeleton Loaders"
Cohesion: 0.33
Nodes (10): ScheduleLoading(), WeekToolbarSkeleton(), StockLoading(), TrebovanjeLoading(), DashboardSkeleton(), ListLoading(), KpiSkeletonRow(), Skeleton() (+2 more)

### Community 135 - "OpenGraph Image"
Cohesion: 0.19
Nodes (12): alt, contentType, fontFiles, OpenGraphImage(), runtime, size, runtime, publicPageMetadata() (+4 more)

### Community 136 - "Checklist Template Sheet"
Cohesion: 0.22
Nodes (11): CreateTemplateSheet(), addItem(), handleClose(), onSubmit(), reset(), CreateTemplateSheetProps, DraftItem, emptyItem() (+3 more)

### Community 137 - "Public Settings & Autoconfirm"
Cohesion: 0.18
Nodes (11): AppPublicSettings, DEFAULT_PUBLIC_SETTINGS, parsePublicSettings(), getPublicSettings, isMaintenanceEnabledCached(), MAINTENANCE_CACHE_TTL_MS, AuthError, AutoConfirmOutcome (+3 more)

### Community 138 - "Dashboard Today"
Cohesion: 0.25
Nodes (14): CODES, ORDER, loadMyRun(), loadTablaToday(), TablaCrew, tablaCrew(), TablaCrewPerson, TablaGap (+6 more)

### Community 139 - "Public Schedule Payload"
Cohesion: 0.14
Nodes (14): collectKeys(), parsePublicSchedule(), PUBLIC_ASSIGNMENT_KEYS, PUBLIC_EMPLOYEE_KEYS, PUBLIC_SCHEDULE_ROOT_KEYS, PUBLIC_SHARE_FORBIDDEN_KEY_PATTERN, publicAssignmentSchema, publicEmployeeSchema (+6 more)

### Community 140 - "NPM Scripts"
Cohesion: 0.12
Nodes (16): scripts, build, check:pwa-icons, db:types, dev, fonts:og, lint, lint:secrets (+8 more)

### Community 141 - "Postgres Index & RLS Rules"
Cohesion: 0.14
Nodes (13): Enable pg_stat_statements for Query Analysis, Maintain Table Statistics with VACUUM and ANALYZE, Create Composite Indexes for Multi-Column Queries, Use Covering Indexes to Avoid Table Lookups, Choose the Right Index Type for Your Data, Add Indexes on WHERE and JOIN Columns, Use Partial Indexes for Filtered Queries, Add Constraints Safely in Migrations (+5 more)

### Community 142 - "Recipe Detail & Offline"
Cohesion: 0.21
Nodes (13): CookRecipePage(), RecipeFoodCostPage(), RecipeItemRow, RecipePageProps, RecipePriceHistory(), toCalcUnit(), LoadState, OfflineRecipeClient() (+5 more)

### Community 143 - "Sentry & Instrumentation"
Cohesion: 0.33
Nodes (10): onRequestError, register(), scrubData(), scrubPath(), scrubSentryEvent(), scrubText(), scrubUrl(), SENSITIVE_HEADERS (+2 more)

### Community 144 - "Food Cost Alert Formatting"
Cohesion: 0.20
Nodes (12): buildWidgetRow(), FoodCostWidgetRow, sortOverTargetRows(), buildPriceSuggestion(), ceilMoney(), CostShareIngredient, foodCostDiffPp(), formatDiffPp() (+4 more)

### Community 145 - "usePlan Hook"
Cohesion: 0.25
Nodes (13): fetchPlanDetails(), hasProFeatures(), isPaidPlan(), normalizePlanId(), DbPlan, isFree(), isPaid(), isPremium() (+5 more)

### Community 146 - "PWA Icon Version Check"
Cohesion: 0.14
Nodes (13): actual, configPath, configVersion, expected, extra, extractVersion(), icons, manifest (+5 more)

### Community 147 - "CSP Report Endpoint"
Cohesion: 0.27
Nodes (11): ACCEPTED_TYPES, POST(), allowCspLog(), blockedSource(), CSP_REPORT_MAX_BYTES, CspViolation, isRecord(), pageUrl() (+3 more)

### Community 148 - "Offline Role Guard"
Cohesion: 0.22
Nodes (11): initialsFrom(), ShellContext, OfflineRoleGuard(), SHELL_ROLE_KEY, shouldClearOfflineCache(), canSeeCosts(), ROLE_LABEL, loadShellContext() (+3 more)

### Community 149 - "POS Column Detection"
Cohesion: 0.32
Nodes (12): detectColumns(), FIXED_COLUMNS, AMOUNT_ALIASES, DATE_ALIASES, isAmountHeader(), isDateHeader(), isNameHeader(), isQtyHeader() (+4 more)

### Community 150 - "Paddle Billing SQL"
Cohesion: 0.15
Nodes (8): public.authorize_billing_account_deletion(), public.billing_entitlement_row(), public.delete_billing_account(), public.paddle_checkout_authorizations, public.paddle_events, public.paddle_released_customers, public.login_event_record(), public.authorize_billing_account_deletion()

### Community 151 - "Venue Food Cost Target SQL"
Cohesion: 0.16
Nodes (8): idx_stock_moves_user_id, idx_stock_moves_venue_id_ingredient_id_created_at, stock_moves_workspace_id_idx, public.normativ_sales(), public.record_manual_sale(), public.undo_manual_sale(), recipe_sales_manual_sale_recipe_uidx, public.consumption_variance()

### Community 152 - "POS Parse Route"
Cohesion: 0.22
Nodes (9): dynamic, jsonError(), POST(), runtime, isParsePosFileError(), POS_IMPORT_MAX_BYTES, posFormatModeSchema, PosFormatMode (+1 more)

### Community 153 - "Settings Nav"
Cohesion: 0.26
Nodes (9): SettingsLayout(), DANGER, Item, ITEMS, SettingsNav(), SettingsSectionHead(), PageHeader(), PageHeaderProps (+1 more)

### Community 154 - "Supabase Skill Docs"
Cohesion: 0.15
Nodes (12): Skill feedback issue template, Supabase skill changelog, Supabase Postgres Best Practices changelog, Rule categories by priority (query, conn, security, schema, lock, data, monitor, advanced), Supabase Postgres Best Practices skill, Skill feedback procedure, Exposing tables to the Data API, Supabase MCP server (+4 more)

### Community 155 - "PDF Exports"
Cohesion: 0.18
Nodes (9): buildNormativiPdf(), FONT_PATH, NormativiPdfInput, roundWaste(), buildPurchaseOrderPdf(), FONT_PATH, PurchaseOrderPdfInput, pdf-lib@^1.17.1 (+1 more)

### Community 156 - "POS Recipe Matching"
Cohesion: 0.23
Nodes (12): BestRecipeMatch, bestRecipeMatch(), bigramCounts(), diceCoefficient(), MATCH_SCORE_HIGH, MATCH_SCORE_MEDIUM, MatchBand, matchBand() (+4 more)

### Community 157 - "Purchase Order List"
Cohesion: 0.33
Nodes (10): Props, PurchaseOrdersPage(), asPoStatus(), belgradeDay(), parseStatusFilter(), poAmount(), PoItemLite, poKpis() (+2 more)

### Community 158 - "Command Palette"
Cohesion: 0.23
Nodes (9): buildCommands(), Command, CommandPalette(), onInputKey(), run(), normalize(), OPEN_COMMAND_PALETTE_EVENT, openCommandPalette() (+1 more)

### Community 159 - "PWA Manifest"
Cohesion: 0.17
Nodes (11): background_color, description, display, icons, lang, name, orientation, scope (+3 more)

### Community 160 - "Stock SQL"
Cohesion: 0.30
Nodes (11): public.enforce_stock_item_limit(), public.stock_levels, public.stock_moves, stock_levels_enforce_free_limit, stock_levels_ingredient_id_idx, stock_levels_set_updated_at, stock_levels_venue_id_idx, stock_moves_created_at_idx (+3 more)

### Community 161 - "Waste SQL"
Cohesion: 0.30
Nodes (10): public.waste_entries, waste_entries_before_insert, waste_entries_client_id_uidx, waste_entries_corrects_entry_uidx, waste_entries_ingredient_id_idx, waste_entries_no_delete, waste_entries_no_update, waste_entries_recipe_id_idx (+2 more)

### Community 162 - "Cook Price Isolation SQL"
Cohesion: 0.17
Nodes (3): tmp_pos_deductions, tmp_pos_recipe_portions, tmp_pos_sale_lines

### Community 163 - "Skladiste Offline Page"
Cohesion: 0.24
Nodes (10): DeferredOfflineCache(), loadRecipes(), loadTemplates(), SkladisteLoadMeta, SkladistePage(), VenueRow, CachedIngredient, RECENT_RECIPE_LIMIT (+2 more)

### Community 164 - "Kitchen CSV Files"
Cohesion: 0.22
Nodes (9): IngredientLineInput, buildKitchenCsv(), csvCell(), currency, FONT_PATH, formatNumber(), IngredientExportRow, RecipeExportItem (+1 more)

### Community 165 - "Waste Schemas"
Cohesion: 0.18
Nodes (10): addWasteCorrectionSchema, addWasteEntrySchema, isoDateSchema, WASTE_REASONS, WasteExportFormat, wasteExportFormatSchema, wasteExportQuerySchema, wasteQuantitySchema (+2 more)

### Community 166 - "Team/Business Plans SQL"
Cohesion: 0.22
Nodes (6): normalize_profile_plan_input, normalize_subscription_plan_input, public.get_entitlements(), public.normalize_profile_plan_input(), public.normalize_subscription_plan_input(), tenant_private.workspace_member_limit()

### Community 167 - "Reservation Emails"
Cohesion: 0.36
Nodes (9): formatSlot(), emailReservation(), emailReservationCancelled(), emailReservationConfirmed(), GuestNotice, Mail, ownerEmails(), ReservationMail (+1 more)

### Community 168 - "Order Quantity Math"
Cohesion: 0.33
Nodes (9): applyEditedQuantities(), ceilToPack(), computeOrderQty(), mergeOrderCandidates(), OrderLineDraft, parGap(), roundQty2(), roundQty3() (+1 more)

### Community 169 - "Legal Consents SQL"
Cohesion: 0.27
Nodes (8): legal_consents_user_document_accepted_idx, legal_consents_user_id_idx, on_auth_user_legal_consents, public.legal_consents, public.record_signup_legal_consents(), legal_consents_user_document_accepted_idx, legal_consents_user_id_idx, public.legal_consents

### Community 170 - "Food Cost Alerts SQL"
Cohesion: 0.33
Nodes (9): alerts_active_kind_subject_uidx, alerts_workspace_created_at_idx, alerts_workspace_unread_idx, digest_runs_workspace_id_idx, public.alerts, public.digest_runs, public.recipe_cost_snapshot, recipe_cost_snapshot_recipe_id_uidx (+1 more)

### Community 171 - "Analytics Consent"
Cohesion: 0.44
Nodes (7): AnalyticsConsentBanner(), ANALYTICS_CONSENT_STORAGE_KEY, ANALYTICS_ENABLED, AnalyticsConsent, canLoadAnalytics(), readAnalyticsConsent(), writeAnalyticsConsent()

### Community 172 - "PWA Install Hint"
Cohesion: 0.50
Nodes (7): InstallHint(), InstallHintProps, bumpVisitCount(), dismissInstallHint(), getVisitCount(), isInstallHintDismissed(), safeStorage()

### Community 173 - "Design Guide Docs"
Cohesion: 0.25
Nodes (8): DESIGN.md (Fudcost design guidelines), UI components and states, Responsive navigation (desktop, tablet, mobile), Screens and status table, Design tokens (globals.css), README.md (Fudcost overview), CI quality checks (GitHub Actions), Pre-release checklist

### Community 174 - "Ad Script & Admin Docs"
Cohesion: 0.22
Nodes (9): Fudcost 20s ad script and prompts, AI video and image generation prompts, Serbian narration script, Four-shot ad sequence (9:16), Admin panel (2FA, step-up), Architecture and security model (middleware, RLS, CSP, rate limit), Fudcost PWA for professional kitchens, App modules (recipes, ingredients, stock, HACCP, schedule...) (+1 more)

### Community 175 - "ESLint Config"
Cohesion: 0.22
Nodes (6): compat, __dirname, eslintConfig, __filename, @eslint/eslintrc@^3.3.1, @eslint/eslintrc

### Community 176 - "POS Date Parsing"
Cohesion: 0.33
Nodes (8): belgradeToday(), belgradeYesterday(), coerceCellDate(), detectDateFromFileName(), parseSaleDateInput(), POS_IMPORT_TZ, previousBelgradeDate(), validateYmd()

### Community 177 - "Security Review"
Cohesion: 0.25
Nodes (9): SECURITY_REVIEW.md (static security review 2026-12-03), Unmaintained dependencies (exceljs, sentry) finding, Medium: session cookies readable by JS, Medium: password change without re-auth, Rate limiter fail-open and HMAC key fallback findings, Schedule share links never expire finding, Checked and sound controls, Upload size limit bypass finding (+1 more)

### Community 178 - "Manual Entitlements SQL"
Cohesion: 0.39
Nodes (7): manual_entitlements_ends_at_idx, manual_entitlements_no_overlap, manual_entitlements_pilot_source_key, manual_entitlements_user_idx, public.active_manual_entitlement(), public.manual_entitlements, public.manual_entitlements_no_overlap()

### Community 179 - "Admin Insight SQL"
Cohesion: 0.31
Nodes (4): paddle_webhook_failures_open_idx, public.paddle_webhook_failure_clear(), public.paddle_webhook_failure_record(), public.paddle_webhook_failures

### Community 180 - "Stolovi Plan Doc"
Cohesion: 0.25
Nodes (8): Modul Stolovi plan (table reservations), 2D/3D floor plan editor and public page, Pro plan gate for tableReservations, Resend reservation emails, Reservations data model and double-booking rule, Three.js / React Three Fiber, Plans and limits (Free, Pro, Business), Resend email

### Community 181 - "Workspace Store"
Cohesion: 0.25
Nodes (4): useWorkspaceStore, WorkspaceStoreState, zustand@^5.0.5, zustand

### Community 182 - "Deploy & Edge Function Docs"
Cohesion: 0.29
Nodes (8): Production deploy steps, Paddle Billing, Supabase (Auth, Postgres RLS, Realtime, Edge Functions), CSP allows any Paddle subdomain finding, Supabase Edge Functions README, POST /api/account/delete Next.js route, Edge function CORS (ALLOWED_ORIGINS), delete-account legacy edge function

### Community 183 - "Shift Checklist Items SQL"
Cohesion: 0.43
Nodes (6): idx_shift_checklist_items_checked_by, idx_shift_checklist_items_run_id, idx_shift_checklist_items_updated_at, public.shift_checklist_items, public.shift_checklist_items_set_updated_at(), shift_checklist_items_touch

### Community 184 - "Normativi i18n & States"
Cohesion: 0.38
Nodes (3): Error(), NormativiLoading(), normativiSr

### Community 186 - "Stripe Events SQL"
Cohesion: 0.33
Nodes (3): public.billing_locks, public.finish_stripe_event(), public.stripe_events

### Community 187 - "Workspaces Schema"
Cohesion: 0.52
Nodes (6): public.workspace_invites, public.workspace_members, public.workspaces, workspace_invites_email_idx, workspace_invites_workspace_id_idx, workspace_members_user_id_idx

### Community 188 - "Subscriptions SQL"
Cohesion: 0.29
Nodes (7): normalize_subscription_plan_input, public.billing_entitlement_row(), public.normalize_subscription_plan_input(), public.subscriptions, subscriptions_set_updated_at, subscriptions_status_plan_price_idx, subscriptions_user_id_idx

### Community 189 - "Postgres Locking Rules"
Cohesion: 0.33
Nodes (6): Use UPSERT for Insert-or-Update Operations, Use Advisory Locks for Application-Level Locking, Prevent Deadlocks with Consistent Lock Ordering, Keep Transactions Short to Reduce Lock Contention, Use SKIP LOCKED for Non-Blocking Queue Processing, SELECT FOR UPDATE row locking

### Community 191 - "Offline Sync Trigger"
Cohesion: 0.47
Nodes (3): OfflineSync(), OfflineSyncResult, syncOfflineQueues()

### Community 192 - "Stock Alert Classification"
Cohesion: 0.47
Nodes (5): hasMinPlan(), classifyStockAlert(), StockAlertStatus, effectiveUsedToday(), usedTodayValue()

### Community 193 - "Shift Timer Alerts"
Cohesion: 0.60
Nodes (5): getAudioContext(), notifyTimerEnd(), playTimerEndSound(), signalTimerEnd(), vibrateTimerEnd()

### Community 195 - "Postgres Connection Rules"
Cohesion: 0.40
Nodes (5): Configure Idle Connection Timeouts, Set Appropriate Connection Limits, Use Connection Pooling for All Applications, Use Prepared Statements Correctly with Pooling, PgBouncer transaction-mode pooling

### Community 196 - "Legal Company Config"
Cohesion: 0.40
Nodes (4): LEGAL_ADDRESS, LEGAL_COMPANY_NAME, LEGAL_EMAIL, LEGAL_LAST_UPDATED

### Community 197 - "pnpm Overrides"
Cohesion: 0.40
Nodes (5): cross-spawn@>=7.0.0 <7.1.0, postcss, rollup@>=3.0.0 <3.30.0, pnpm, overrides

### Community 198 - "Postgres Schema Rules"
Cohesion: 0.50
Nodes (3): Choose Appropriate Data Types, Use Lowercase Identifiers for Compatibility, Select Optimal Primary Key Strategy

### Community 199 - "Agent & Security Rules"
Cohesion: 0.50
Nodes (3): AGENTS.md (Grok project rules), fudcost project snapshot (Next.js, TypeScript), Critical: service-role key in git history

### Community 200 - "Changelog"
Cohesion: 0.50
Nodes (4): Changelog, Paddle billing and subscriptions with grace period, Phase 1 security (nonce CSP, route classes), Stock alerts and purchase orders (P8 F4)

### Community 201 - "Recipe Cost Ad Image"
Cohesion: 0.83
Nodes (4): Fudcost recipe cost calculation ad screenshot, Food cost percentage vs target (30,6% in 28-32% range), Recipe cost breakdown (Karadjordjeva snicla, 364,40 din per portion), Suggested selling price (1.220 din for 30% target)

### Community 203 - "Magacin Landing Image"
Cohesion: 0.50
Nodes (4): Ingredient Stock Table with Status Badges and Level Bars, Stock KPI Summary Cards, Low Stock Alert Concept, Magacin Stock Screen (Stanje)

### Community 204 - "Nabavka Landing Image"
Cohesion: 0.67
Nodes (4): Dark UI with Orange Accent Marketing Style, Purchase Orders by Supplier Panel, Nabavka (Purchasing) Screen Screenshot, What to Buy Low-Stock List Panel

### Community 205 - "Pileca Supa Landing Image"
Cohesion: 0.67
Nodes (4): Pileca supa recipe cost calculator screenshot, Dark UI with orange accent in browser frame, Food cost 30% and suggested price with VAT, Per-portion recipe costing (200 din)

### Community 206 - "Recipe Portion Landing Image"
Cohesion: 0.83
Nodes (4): Recipe Portion Cost Screenshot (Karadjordjeva snicla), Food Cost Percentage and Suggested Selling Price, Recipe Ingredient Cost Table (normativ), Portion Cost Calculation

### Community 207 - "Trebovanje Landing Image"
Cohesion: 0.50
Nodes (4): Dark UI with orange accent, Kitchen requests to warehouse workflow, Trebovanje (Requisition) Screen Mockup, Item status tracking (Zatrazeno/Delimicno/Izdato)

### Community 210 - "Postgres JSONB & FTS Rules"
Cohesion: 0.67
Nodes (3): Use tsvector for Full-Text Search, Index JSONB Columns for Efficient Querying, GIN index

### Community 211 - "Postgres Rule Templates"
Cohesion: 0.67
Nodes (3): Writing Guidelines for Postgres References, Postgres Rule Section Definitions, Postgres Reference Rule Template

### Community 212 - "Fudcost Logo SVG"
Cohesion: 0.67
Nodes (3): Brand palette: orange #FF6B35 on near-black #0B0B0E, Serving cloche (food dome) glyph, Fudcost App Logo (orange rounded square with black cloche icon)

### Community 213 - "Supplier Invoice Ad Image"
Cohesion: 0.67
Nodes (3): Chef holding supplier invoice (marketing photo), Professional kitchen cost control problem, Supplier invoice (racun dobavljaca) with blurred line items

### Community 214 - "Snicla Ad Image"
Cohesion: 0.67
Nodes (3): Karadjordjeva snicla (breaded rolled schnitzel with fries, tartar sauce, lemon), Karadjordjeva snicla marketing photo, Chef presenting plate in professional kitchen

### Community 215 - "Fudcost Icon Ad Image"
Cohesion: 0.67
Nodes (3): fudcost App Icon, Black serving cloche (dome) on tray symbol, Orange and near-black brand palette

### Community 216 - "Icon v3 SVG"
Cohesion: 1.00
Nodes (3): Fudcost App Icon v3, Orange (#FF6B35) and near-black (#0B0B0E) brand palette, Cloche (serving dome) glyph

### Community 217 - "Shift & Checklist Landing Image"
Cohesion: 1.00
Nodes (3): Shift Schedule and Checklists Screenshot, Shift Checklist (Cek-lista smene), Weekly Staff Schedule (Nedeljni raspored)

## Knowledge Gaps
- **84 isolated node(s):** `RFC-8058`, `RFC-8058`, `RFC-4180`, `Supabase Postgres Best Practices changelog`, `Rule categories by priority (query, conn, security, schema, lock, data, monitor, advanced)` (+79 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1712 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **40 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `Auth Layouts & UI Controls` to `Stock Workspace & History`, `Admin Account Actions`, `Stolovi Page & Tabs`, `Marketing Layout & Pricing`, `Feature Pages (Allergens, Normativi, Reviews)`, `Recipes Workspace & DataTable`, `Google Reviews Integration`, `OpenGraph Image`, `Ingredient Creation & Food Cost Calc`, `POS & Excel Import UI`, `Support Tickets`, `Checklist Template Sheet`, `Purchase Orders & Versioned Update`, `Workspace Permissions & Settings`, `Recipe Detail & Offline`, `Marketing Landing Page`, `Account Settings & Security`, `Auth Actions & Callback`, `Admin Banners & Campaigns`, `Toasts, Sheets & MFA UI`, `Admin Accounts Loader`, `List Prices & Plan Cards`, `Schedule Page`, `Settings Nav`, `CSP, Middleware & Admin Invite`, `Floor Plan Editor`, `Command Palette`, `Page Intro Animations`, `Dashboard Client & First Run`, `App Page Routes`, `Email Unsubscribe & Marketing`, `Venue Menu & Floor Actions`, `Export Routes & Waste Actions`, `Analytics Consent`, `Login & Register Pages`, `Legal Documents`, `Cook Recipes Page`, `Public Reservations Page`, `Premium Lock UI`, `Admin Audit Log & CSV`, `Admin Root Layout`, `Root Layout & Auth Routes`, `Legal Consent & App Layout`, `Manage Subscription`, `Checkout Flow`, `Admin System Overview`, `Public Schedule Share`, `Daily Brief Widget`, `Next Config & Dev Deps`, `Runtime Dependencies`, `Admin Nav & Roles`, `Shift Checklist Pages`, `Batch Scaler Page & DB Types`, `Admin MFA & Step-Up`, `Route Error Boundaries`, `FAQ & Refund Options`, `HACCP Workspace & Empty States`, `Bottom Nav & Tutorial Page`, `Kako Poceti Page`, `Sidebar & Logo Mark`, `Support Actions & Admin Guard`, `Schedule Server Actions`, `Route Loading States`, `Landing Hero`, `Schedule Team View`, `Admin Search`, `Admin Stats`, `Admin MRR & Plans`, `Forgot Password & 2FA Pages`, `Tutorial Guide`, `Reservations Panel`, `App Shell`, `Session Policy & Cookies`?**
  _High betweenness centrality (0.086) - this node is a cross-community bridge._
- **What connects `RFC-8058`, `RFC-8058`, `RFC-4180` to the rest of the system?**
  _84 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Stock Workspace & History` be split into smaller, more focused modules?**
  _Cohesion score 0.033664185277088504 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Auth Layouts & UI Controls` to `Stock Workspace & History`, `Admin Account Actions`, `Marketing Layout & Pricing`, `Feature Pages (Allergens, Normativi, Reviews)`, `Recipes Workspace & DataTable`, `Ingredient Creation & Food Cost Calc`, `Checklist Template Sheet`, `POS & Excel Import UI`, `Support Tickets`, `Public Settings & Autoconfirm`, `Workspace Permissions & Settings`, `Recipe Detail & Offline`, `Admin Banners & Campaigns`, `Account Settings & Security`, `Auth Actions & Callback`, `Marketing Landing Page`, `Toasts, Sheets & MFA UI`, `Admin Accounts Loader`, `List Prices & Plan Cards`, `Offline Role Guard`, `Settings Nav`, `Schedule Page`, `Floor Plan Editor`, `Command Palette`, `Page Intro Animations`, `Dashboard Client & First Run`, `Schedule Grid Editor`, `App Page Routes`, `Skladiste Offline Page`, `Trebovanje Requisitions`, `Venue Menu & Floor Actions`, `Recipe List Queries`, `Analytics Consent`, `Login & Register Pages`, `PWA Install Hint`, `Cook Recipes Page`, `Combobox & Dropdowns`, `Public Reservations Page`, `Offline Cache Seeder`, `Premium Lock UI`, `Shift Templates & Schedule Math`, `Admin Root Layout`, `3D Floor Plan`, `Offline Sync Trigger`, `Legal Consent & App Layout`, `Manage Subscription`, `Checkout Flow`, `Public Schedule Share`, `Daily Brief Widget`, `Next Config & Dev Deps`, `Runtime Dependencies`, `Admin Nav & Roles`, `Admin MFA & Step-Up`, `Route Error Boundaries`, `HACCP Workspace & Empty States`, `Bottom Nav & Tutorial Page`, `Kako Poceti Page`, `Schedule Report Export`, `Sidebar & Logo Mark`, `Support Actions & Admin Guard`, `Route Loading States`, `Landing Hero`, `Schedule Team View`, `Admin Search`, `Forgot Password & 2FA Pages`, `Calendar Picker`, `Tutorial Guide`, `Reservations Panel`, `App Shell`?**
  _High betweenness centrality (0.076) - this node is a cross-community bridge._
- **Should `Admin Account Actions` be split into smaller, more focused modules?**
  _Cohesion score 0.04395165318150035 - nodes in this community are weakly interconnected._
- **Why does `cn()` connect `Feature Pages (Allergens, Normativi, Reviews)` to `Stock Workspace & History`, `Auth Layouts & UI Controls`, `Stolovi Page & Tabs`, `Marketing Layout & Pricing`, `Recipes Workspace & DataTable`, `Skeleton Loaders`, `Ingredient Creation & Food Cost Calc`, `Checklist Template Sheet`, `POS & Excel Import UI`, `Support Tickets`, `Purchase Orders & Versioned Update`, `Marketing Landing Page`, `Account Settings & Security`, `Toasts, Sheets & MFA UI`, `List Prices & Plan Cards`, `Schedule Page`, `Settings Nav`, `Floor Plan Editor`, `Command Palette`, `Dashboard Client & First Run`, `App Page Routes`, `Plan Compare & Entitlements`, `Login & Register Pages`, `PWA Install Hint`, `Cook Recipes Page`, `Combobox & Dropdowns`, `Public Reservations Page`, `Premium Lock UI`, `Shift Templates & Schedule Math`, `Batch Scaler`, `3D Floor Plan`, `Legal Consent & App Layout`, `Checkout Flow`, `Admin MFA & Step-Up`, `Offline Checklist Sync`, `HACCP Workspace & Empty States`, `Bottom Nav & Tutorial Page`, `Kako Poceti Page`, `Sidebar & Logo Mark`, `Route Loading States`, `Landing Hero`, `Schedule Team View`, `Admin Search`, `Forgot Password & 2FA Pages`, `Calendar Picker`, `Tutorial Guide`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **Should `Auth Layouts & UI Controls` be split into smaller, more focused modules?**
  _Cohesion score 0.04006284367635507 - nodes in this community are weakly interconnected._