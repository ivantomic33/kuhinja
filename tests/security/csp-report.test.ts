import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/csp-report/route";
import { allowCspLog, CSP_REPORT_MAX_BYTES, parseCspReports, resetCspLogThrottle } from "@/lib/security/csp-report";
import { classifyRoute } from "@/lib/auth/routes";

const legacy = {
  "csp-report": {
    "document-uri": "https://app.example.test/r/s3cr3t-share?code=abc#x",
    "effective-directive": "script-src-elem",
    "blocked-uri": "https://evil.example.test/steal.js?c=cook@example.test",
    "source-file": "https://app.example.test/invite/inv_tok",
    "line-number": 12,
    disposition: "enforce",
  },
};

function post(body: string, type = "application/csp-report") {
  return POST(new Request("http://localhost/api/csp-report", { method: "POST", headers: { "content-type": type }, body }));
}

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  resetCspLogThrottle();
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe("CSP report endpoint (#18)", () => {
  it("is public so browsers can post without cookies", () => {
    expect(classifyRoute("/api/csp-report")).toBe("public");
  });

  it("keeps only scrubbed fields from report-uri bodies", () => {
    const [report] = parseCspReports(JSON.stringify(legacy));
    expect(report).toEqual({
      directive: "script-src-elem",
      blocked: "https://evil.example.test",
      document: "https://app.example.test/r/[token]?code=[Filtered]#[Filtered]",
      source: "https://app.example.test/invite/[token]",
      line: 12,
      disposition: "enforce",
    });
  });

  it("parses Reporting API bodies and ignores other report types", () => {
    const reports = parseCspReports(JSON.stringify([
      { type: "csp-violation", body: { effectiveDirective: "style-src-elem", blockedURL: "inline", documentURL: "https://app.example.test/dashboard" } },
      { type: "deprecation", body: { id: "x" } },
    ]));
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ directive: "style-src-elem", blocked: "inline", document: "https://app.example.test/dashboard" });
    expect(parseCspReports("not json")).toEqual([]);
  });

  it("logs scrubbed reports and answers 204", async () => {
    const response = await post(JSON.stringify(legacy));
    expect(response.status).toBe(204);
    const logged = JSON.stringify(warn.mock.calls);
    for (const secret of ["s3cr3t-share", "inv_tok", "cook@example.test", "code=abc", "steal.js"]) {
      expect(logged).not.toContain(secret);
    }
  });

  it("rejects wrong content types and oversized bodies", async () => {
    expect((await post("{}", "text/plain")).status).toBe(415);
    expect((await post("x".repeat(CSP_REPORT_MAX_BYTES + 1))).status).toBe(413);
    expect(warn).not.toHaveBeenCalled();
  });

  it("throttles logging per instance", () => {
    const now = 1_000_000;
    const allowed = Array.from({ length: 100 }, () => allowCspLog(now)).filter(Boolean).length;
    expect(allowed).toBe(60);
    expect(allowCspLog(now + 60_000)).toBe(true);
  });
});
