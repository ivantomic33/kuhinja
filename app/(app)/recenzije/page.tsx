import type { Metadata } from "next";
import { ReviewsWorkspace, type ReviewsConnection, type ReviewItem } from "@/components/reviews/ReviewsWorkspace";
import { ROLE_RANK } from "@/lib/auth/permissions";
import { reviewStats, type LocationOption } from "@/lib/reviews/google";
import { reviewsCopy as c } from "@/lib/i18n/reviews";
import { createClient } from "@/lib/supabase/server";
import { requirePageRole } from "@/lib/workspace/server";

export const metadata: Metadata = { title: c.title };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function ReviewsPage({ searchParams }: { searchParams: SearchParams }) {
  const workspace = await requirePageRole("chef");
  const params = await searchParams;
  const errorKey = first(params.error);
  const notice = errorKey ? c.errors[errorKey] ?? c.errors.google! : first(params.connected) ? c.connectedNotice : null;
  const filter = first(params.filter);

  if (!workspace) {
    return <ReviewsWorkspace state={{ kind: "none" }} notice={null} initialFilter="sve" />;
  }

  const supabase = await createClient();
  const { data: allowed } = await supabase.rpc("workspace_has_feature", {
    p_workspace_id: workspace.workspaceId,
    p_feature: "reviewAlerts",
  });
  if (allowed !== true) {
    return <ReviewsWorkspace state={{ kind: "locked" }} notice={null} initialFilter="sve" />;
  }

  const canManage = ROLE_RANK[workspace.role] >= ROLE_RANK.manager;
  // google_reviews / google_connections nisu u generisanim tipovima — RLS važi i ovde.
  const db = supabase as unknown as {
    from: (table: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  };
  const [connectionRes, reviewsRes] = await Promise.all([
    canManage
      ? db.from("google_connections")
        .select("status, google_email, location_title, locations, last_sync_at, last_error")
        .eq("workspace_id", workspace.workspaceId)
        .maybeSingle()
      : Promise.resolve({ data: null }),
    db.from("google_reviews")
      .select("id, rating, comment, reviewer_name, created_at_google, reply_comment, reply_updated_at")
      .eq("workspace_id", workspace.workspaceId)
      .order("created_at_google", { ascending: false })
      .limit(300),
  ]);

  const rows = (reviewsRes.data ?? []) as Array<{
    id: string;
    rating: number | null;
    comment: string | null;
    reviewer_name: string | null;
    created_at_google: string;
    reply_comment: string | null;
    reply_updated_at: string | null;
  }>;
  const reviews: ReviewItem[] = rows.map((row) => ({
    id: row.id,
    rating: row.rating,
    comment: row.comment,
    reviewerName: row.reviewer_name,
    createdAt: row.created_at_google,
    replyComment: row.reply_comment,
  }));
  const stats = reviewStats(reviews);

  const raw = connectionRes.data as {
    status: ReviewsConnection["status"];
    google_email: string | null;
    location_title: string | null;
    locations: LocationOption[] | null;
    last_sync_at: string | null;
    last_error: string | null;
  } | null;
  const connection: ReviewsConnection | null = raw
    ? {
      status: raw.status,
      email: raw.google_email,
      locationTitle: raw.location_title,
      locations: Array.isArray(raw.locations) ? raw.locations : [],
      lastSyncAt: raw.last_sync_at,
      lastError: raw.last_error,
    }
    : null;

  return (
    <ReviewsWorkspace
      state={{ kind: "ready", canManage, connection, reviews, stats }}
      notice={notice}
      initialFilter={filter === "lose" || filter === "bez" ? filter : "sve"}
    />
  );
}
