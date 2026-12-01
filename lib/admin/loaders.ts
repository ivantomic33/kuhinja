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
