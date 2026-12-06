import { allowCspLog, CSP_REPORT_MAX_BYTES, parseCspReports } from "@/lib/security/csp-report";
import { readBodyText, RequestBodyTooLarge } from "@/lib/security/body-size";

const ACCEPTED_TYPES = ["application/csp-report", "application/reports+json", "application/json"];

/** Receives browser CSP violation reports (see report-uri in lib/security/csp.ts). */
export async function POST(request: Request): Promise<Response> {
  const type = (request.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (!ACCEPTED_TYPES.includes(type)) return new Response(null, { status: 415 });

  let raw: string;
  try {
    raw = await readBodyText(request, CSP_REPORT_MAX_BYTES);
  } catch (error) {
    return new Response(null, { status: error instanceof RequestBodyTooLarge ? 413 : 400 });
  }

  for (const report of parseCspReports(raw)) {
    if (!allowCspLog()) break;
    console.warn("[csp-report]", JSON.stringify(report));
  }
  return new Response(null, { status: 204 });
}
