import { allowCspLog, CSP_REPORT_MAX_BYTES, parseCspReports } from "@/lib/security/csp-report";

const ACCEPTED_TYPES = ["application/csp-report", "application/reports+json", "application/json"];

/** Receives browser CSP violation reports (see report-uri in lib/security/csp.ts). */
export async function POST(request: Request): Promise<Response> {
  const type = (request.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (!ACCEPTED_TYPES.includes(type)) return new Response(null, { status: 415 });

  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > CSP_REPORT_MAX_BYTES) return new Response(null, { status: 413 });
  const raw = await request.text();
  if (raw.length > CSP_REPORT_MAX_BYTES) return new Response(null, { status: 413 });

  for (const report of parseCspReports(raw)) {
    if (!allowCspLog()) break;
    console.warn("[csp-report]", JSON.stringify(report));
  }
  return new Response(null, { status: 204 });
}
