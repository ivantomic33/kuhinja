import "server-only";
import type { AdminSession } from "@/lib/admin/guard";

/**
 * Admin loaders: thin wrappers over SECURITY DEFINER RPCs. Each RPC checks the
 * role + aal2 again in the database (admin_require), and the reader variants
 * strip names/emails/venue lists in SQL, not here.
 */
export type LoadResult<T> = { data: T; error: null } | { data: null; error: string };

async function call<T>(session: AdminSession, fn: string, args?: Record<string, unknown>): Promise<LoadResult<T>> {
  const { data, error } = await session.supabase.rpc(fn, args ?? {});
  if (error) {
    console.error(`[admin:${fn}]`, error.code, error.message);
    return { data: null, error: error.message };
  }
  return { data: data as T, error: null };
}

export type PublicSettings = {
  login_enabled: boolean;
  signup_enabled: boolean;
  email_confirmation_required: boolean;
  email_confirmation_resume_at: string | null;
  maintenance: { enabled: boolean; title: string | null; message: string | null; eta: string | null };
  maintenance_auto_off_at?: string | null;
  maintenance_last_on_at?: string | null;
  maintenance_last_off_at?: string | null;
  maintenance_last_by?: string | null;
};

export type SubscriptionGroupRow = { plan: string | null; price_id: string | null; status?: string; count: number };

export type OverviewData = {
  role: string;
  now: string;
  settings: PublicSettings;
  last_changes: Record<string, { at: string; by: string; reason: string }> | null;
  kpis: {
    total_users: number;
    new_30d: number;
    new_today: number;
    new_7d: number;
    venues_total: number;
    active_venues_7d: number;
  };
  series: { day: string; registrations: number; active_venues: number }[];
  subscriptions: SubscriptionGroupRow[];
  subscriptions_base: { at: string; rows: SubscriptionGroupRow[] };
  plan_mix: { paddle: Record<string, number>; manual: Record<string, number> };
  attention: {
    manual_expired: number;
    manual_expired_example: { label: string | null; ended_at: string } | null;
    manual_expiring_7d: number;
    failed_payments: number;
    failed_oldest_at: string | null;
    unconfirmed_48h: number;
  };
  recent_actions: { id: number; action: string; summary: string; actor: string; at: string; dangerous: boolean }[] | null;
};

export const loadOverview = (s: AdminSession) => call<OverviewData>(s, "admin_overview");

export type PaketiData = {
  role: string;
  total_users: number;
  subscriptions: SubscriptionGroupRow[];
  paid_accounts: number;
  manual: Record<string, number>;
  manual_expiring_14d: number;
  failed: { user_id: string; label: string | null; plan: string; price_id: string | null; since: string }[] | null;
  failed_rows: number;
  failed_price_ids: { plan: string; price_id: string | null }[];
  expiring: { user_id: string; label: string | null; plan: string; ends_at: string; granted_by: string }[] | null;
};

export const loadPaketi = (s: AdminSession) => call<PaketiData>(s, "admin_paketi");

export type AccountRow = {
  user_id: string;
  name: string | null;
  email: string | null;
  venue: string | null;
  plan: string;
  source: "paddle" | "manual" | "free";
  price_id: string | null;
  status: AccountStatus;
  created_at: string;
  last_sign_in_at: string | null;
};
export type AccountStatus = "active" | "past_due" | "manual_expired" | "unconfirmed" | "suspended";

export type AccountList = { total: number; venues_total: number; rows: AccountRow[] };

export const loadAccounts = (
  s: AdminSession,
  q: { search?: string | null; plan?: string | null; source?: string | null; status?: string | null; limit: number; offset: number },
) =>
  call<AccountList>(s, "admin_list_accounts", {
    p_search: q.search || null,
    p_plan: q.plan || null,
    p_source: q.source || null,
    p_status: q.status || null,
    p_limit: q.limit,
    p_offset: q.offset,
  });

export type AccountDetail = {
  role: string;
  user_id: string;
  name: string | null;
  email: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
  confirmation_sent_at: string | null;
  providers: string[];
  venue: string | null;
  members: number;
  plan: string;
  member_limit: number;
  status: AccountStatus;
  manual: { plan: string; starts_at: string; ends_at: string | null } | null;
  manual_last_expired: { plan: string; ends_at: string } | null;
  subscription: {
    plan: string;
    status: string;
    price_id: string | null;
    current_period_end: string | null;
    since: string | null;
    cancel_at_period_end: boolean | null;
  } | null;
  suspension: { reason: string; at: string } | null;
  notes: { id: string; body: string; author: string; at: string }[];
  is_admin: boolean;
};

export const loadAccountDetail = (s: AdminSession, userId: string) =>
  call<AccountDetail | null>(s, "admin_account_detail", { p_user_id: userId });

export type AuditRow = {
  id: number;
  at: string;
  actor_id: string | null;
  actor: string;
  actor_role: string | null;
  action: string;
  summary: string;
  target_id: string | null;
  reason: string;
  ip: string | null;
  dangerous: boolean;
};
export type AuditList = { total: number; rows: AuditRow[]; actors: { id: string; name: string }[] };

export const loadAudit = (
  s: AdminSession,
  q: { search?: string | null; actor?: string | null; action?: string | null; days: number; limit: number; offset: number },
) =>
  call<AuditList>(s, "admin_list_audit", {
    p_search: q.search || null,
    p_actor: q.actor || null,
    p_action: q.action || null,
    p_days: q.days,
    p_limit: q.limit,
    p_offset: q.offset,
  });

type CountPair = { total: number; new: number };

export type StatsData = {
  role: string;
  now: string;
  days: number;
  active_users: { d1: number; d7: number; d30: number; never: number; total: number };
  active_venues: { d7: number; d30: number; total: number };
  funnel: { registered: number; confirmed: number; with_venue: number; with_recipe: number; paying: number; active_7d: number };
  monthly: { month: string; registrations: number; new_paid: number; canceled: number }[];
  billing: {
    new_paid: number;
    canceled: number;
    active_at_start: number;
    trialing: number;
    cancel_scheduled: number;
    past_due: number;
    manual_granted: number;
    paying: number;
  };
  /** rows: support+ only (null for readers). */
  dormant_paying: { count: number; rows: { user_id: string; label: string | null; last_sign_in_at: string | null }[] | null };
  usage: {
    venues: CountPair;
    recipes: CountPair;
    ingredients: CountPair;
    purchase_orders: CountPair;
    waste_entries: CountPair;
    pos_imports: CountPair;
    members: CountPair;
    avg_team: number | null;
    venues_without_recipes: number;
  };
  /** support+ only. */
  top_venues: { owner_id: string; name: string; recipes: number; ingredients: number; members: number; created_at: string }[] | null;
  support: {
    waiting_support: number;
    waiting_user: number;
    resolved: number;
    created: number;
    stale_24h: number;
    median_first_reply_h: number | null;
  };
  /** support+ only. */
  audit_groups: Record<string, number> | null;
  /** owner only. */
  admin_activity: { actor_id: string; actor: string; role: string | null; actions: number; dangerous: number; last_at: string }[] | null;
};

export const loadStats = (s: AdminSession, days: number) => call<StatsData>(s, "admin_stats", { p_days: days });

export type AdminsData = {
  me: string;
  admins: { user_id: string; role: string; name: string; email: string | null; last_sign_in_at: string | null; mfa: boolean; last_ip: string | null }[];
  invites: { id: string; email: string; role: string; created_at: string; expires_at: string }[];
};
export const loadAdmins = (s: AdminSession) => call<AdminsData>(s, "admin_list_admins");

export type BannersData = {
  banners: { id: string; body: string; kind: string; starts_at: string; ends_at: string; plans: string[]; link: string | null; status: string }[];
  audience: Record<string, number>;
};
export const loadBanners = (s: AdminSession) => call<BannersData>(s, "admin_list_banners");

export type MaintenanceData = {
  settings: PublicSettings & { maintenance_auto_off_at: string | null; maintenance_last_on_at: string | null; maintenance_last_off_at: string | null; maintenance_last_by: string | null };
};

export type LoginActivity = {
  days: number;
  tracking_since: string | null;
  unique_users: number;
  logins: number;
  series: { day: string; users: number; logins: number }[];
};
export const loadLoginActivity = (s: AdminSession, days: number) =>
  call<LoginActivity>(s, "admin_login_activity", { p_days: days });

export type LoginHistoryRow = { at: string; ip: string | null; user_agent: string | null; new_ip: boolean };
export const loadLoginHistory = (s: AdminSession, userId: string, limit = 20) =>
  call<LoginHistoryRow[]>(s, "admin_login_history", { p_user_id: userId, p_limit: limit });

export type AlertKind = "payment_failed" | "ticket_stale" | "signup_spike" | "dangerous_action" | "admin_new_ip";

export type SystemHealth = {
  role: string;
  now: string;
  billing: {
    last_event_at: string | null;
    events_24h: number;
    events_7d: number;
    types_7d: { type: string; count: number }[];
    past_due: number;
    past_due_oldest_at: string | null;
    stale_periods: number;
  };
  cron: {
    digest_last_at: string | null;
    digest_days: { day: string; runs: number }[];
    alerts_last_run_at: string | null;
    alerts_runs_24h: number;
    alerts_last_error: string | null;
    alerts_pending: number;
  };
  auth: {
    blocked_24h: { bucket: string; keys: number; blocked: number }[];
    tracking_since: string | null;
    logins_24h: number;
    users_24h: number;
    admin_new_ip_7d: number;
    /** support+ only. */
    admin_logins: { user_id: string; name: string; at: string; ip: string | null; user_agent: string | null; new_ip: boolean }[] | null;
  };
  /** owner only. */
  alerts:
    | { id: number; kind: AlertKind; title: string; body: string; link: string | null; created_at: string; sent_at: string | null; attempts: number; last_error: string | null }[]
    | null;
};
export const loadSystemHealth = (s: AdminSession) => call<SystemHealth>(s, "admin_system_health");

export type TicketStaffMeta = { assigned_to: string | null; assignee: string | null; tags: string[]; notes: number };
export type TicketAdminExtra = {
  meta: Record<string, TicketStaffMeta>;
  notes: { id: string; author: string; body: string; at: string }[];
  admins: { id: string; name: string; role: string }[];
  canned: { id: string; title: string; body: string }[];
  me: string;
};
export const loadTicketAdminExtra = (s: AdminSession, ticketIds: string[], selected: string | null) =>
  call<TicketAdminExtra>(s, "support_ticket_admin_extra", { p_ticket_ids: ticketIds, p_selected: selected });

export type AccountExtra = {
  venues: { id: string; name: string; created_at: string; recipes: number; ingredients: number }[];
  team: { user_id: string; name: string | null; email: string | null; role: string; joined: string }[];
  member_of: { owner_id: string; owner: string | null; role: string }[];
  tickets: { id: string; subject: string; status: string | null; updated_at: string }[];
  tickets_total: number;
  audit: { id: number | string; at: string; actor: string; action: string; summary: string; dangerous: boolean }[];
  last_login: { at: string; ip: string | null } | null;
  logins_30d: number;
  paddle: { customer_id: string | null; subscription_id: string | null; open_failures: number };
};
export const loadAccountExtra = (s: AdminSession, userId: string) =>
  call<AccountExtra | null>(s, "admin_account_extra", { p_user_id: userId });

export type PaddleFailureRow = {
  event_id: string;
  event_type: string;
  occurred_at: string;
  subscription_id: string | null;
  customer_id: string | null;
  user_id: string | null;
  email: string | null;
  reason: string;
  attempts: number;
  first_failed_at: string;
  last_failed_at: string;
  resolved_at: string | null;
  resolution: string | null;
};
export type PaddleFailures = { open: number; rows: PaddleFailureRow[] };
export const loadPaddleFailures = (s: AdminSession, limit = 30) =>
  call<PaddleFailures>(s, "admin_paddle_failures", { p_limit: limit });
