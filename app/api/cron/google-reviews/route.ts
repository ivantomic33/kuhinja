import { NextResponse, type NextRequest } from "next/server";
import { sameSecret } from "@/lib/admin/alert-format";
import {
  CONNECTION_COLUMNS,
  reviewsAdmin,
  syncConnection,
  type ConnectionRow,
} from "@/lib/reviews/google-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BATCH = 25;
const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

/**
 * Sinhronizacija Google recenzija. Zovi na ~15 min sa
 * `Authorization: Bearer $CRON_SECRET`; bez ispravne tajne ruta vraća 404.
 */
async function handle(request: NextRequest) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : null;
  if (!(await sameSecret(token, process.env.CRON_SECRET?.trim()))) {
    return new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const admin = reviewsAdmin();
  const { data, error } = await admin
    .from("google_connections")
    .select(CONNECTION_COLUMNS)
    .eq("status", "active")
    .order("last_sync_at", { ascending: true, nullsFirst: true })
    .limit(BATCH);
  if (error) {
    console.error("[cron:google-reviews]", error.code);
    return NextResponse.json({ ok: false }, { status: 500, headers });
  }

  let synced = 0;
  let failed = 0;
  let alerted = 0;
  for (const connection of (data ?? []) as ConnectionRow[]) {
    try {
      alerted += (await syncConnection(admin, connection)).alerted;
      synced += 1;
    } catch {
      failed += 1;
    }
  }
  return NextResponse.json({ ok: true, synced, failed, alerted }, { headers });
}

export const GET = handle;
export const POST = handle;
