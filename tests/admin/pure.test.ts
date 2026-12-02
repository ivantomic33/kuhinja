import { describe, expect, it } from "vitest";
import { auditQueryString, parseAuditQuery } from "@/lib/admin/audit-filters";
import { confirmWordMatches } from "@/lib/admin/confirm-words";
import { csvCell, toCsv } from "@/lib/admin/csv";
import { belgradeLocalToIso, formatCountdown, formatDateTime, formatNumericDate, formatRelativeDay, isoToBelgradeLocal } from "@/lib/admin/format";
import { isDowngradeFromPaddle, manualEndsAt } from "@/lib/admin/manual-plan";
import { percentChange, summarizeSubscriptions } from "@/lib/admin/mrr";
import { adminNavFor, canOpenAdminPage, deniedAudience, mobileNavFor, roleAtLeast } from "@/lib/admin/roles";
import { hasFreshMfa, isAal2, lastTotpAt } from "@/lib/admin/step-up";

describe("step-up (fake clock)", () => {
  const now = Date.parse("2026-12-01T10:00:00Z");
  const sec = now / 1000;
  it("requires aal2 and a TOTP amr entry within 5 minutes", () => {
    expect(isAal2({ aal: "aal1" })).toBe(false);
    expect(hasFreshMfa({ aal: "aal1", amr: [{ method: "totp", timestamp: sec }] }, now)).toBe(false);
    expect(hasFreshMfa({ aal: "aal2", amr: [{ method: "password", timestamp: sec }] }, now)).toBe(false);
    expect(hasFreshMfa({ aal: "aal2", amr: [{ method: "totp", timestamp: sec - 299 }] }, now)).toBe(true);
    expect(hasFreshMfa({ aal: "aal2", amr: [{ method: "totp", timestamp: sec - 301 }] }, now)).toBe(false);
  });
  it("uses the latest TOTP timestamp", () => {
    expect(lastTotpAt({ amr: [{ method: "totp", timestamp: 10 }, { method: "totp", timestamp: 20 }, { method: "password", timestamp: 99 }] })).toBe(20);
    expect(lastTotpAt({ amr: "nope" })).toBeNull();
  });
});

describe("MRR", () => {
  const interval = (id: string | null) => (id === "yearly-id" ? "yearly" : id === "monthly-id" ? "monthly" : null);
  it("counts yearly as ÷12, keeps manual out of MRR and past_due as failed", () => {
    const s = summarizeSubscriptions(
      [
        { plan: "pro", price_id: "monthly-id", status: "active", count: 2 },
        { plan: "pro", price_id: "yearly-id", status: "active", count: 1 },
        { plan: "advanced", price_id: "monthly-id", status: "trialing", count: 1 },
        { plan: "team", price_id: "monthly-id", status: "past_due", count: 1 },
        { plan: "starter", price_id: "monthly-id", status: "canceled", count: 5 },
      ],
      { pro: 3 },
      interval,
    );
    const pro = s.rows.find((r) => r.plan === "pro")!;
    expect(pro).toMatchObject({ monthly: 2, yearly: 1, manual: 3, total: 6 });
    expect(pro.mrr).toBe(Math.round(2 * 1990 + (1990 * 10) / 12));
    expect(s.rows.find((r) => r.plan === "business")!.monthly).toBe(1);
    expect(s.paid).toBe(4);
    expect(s.manual).toBe(3);
    expect(s.failedCount).toBe(1);
    expect(s.failedAmount).toBe(3990);
    expect(s.mrr).toBe(pro.mrr + 5990);
  });
  it("percent change is null on a zero base", () => {
    expect(percentChange(110, 100)).toBeCloseTo(10);
    expect(percentChange(5, 0)).toBeNull();
  });
});

describe("CSV", () => {
  it("escapes quotes, separators and spreadsheet formulas", () => {
    expect(csvCell('a"b')).toBe('"a""b"');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("+381")).toBe("'+381");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell("@x")).toBe("'@x");
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell(null)).toBe("");
  });
  it("adds a BOM and CRLF rows", () => {
    expect(toCsv(["Ko", "Šta"], [["Ivan", "x"]])).toBe("\uFEFFKo,Šta\r\nIvan,x\r\n");
  });
});

describe("Belgrade formatting", () => {
  it("formats dd.mm.yyyy. and 24h time in Europe/Belgrade", () => {
    expect(formatNumericDate("2026-12-01T23:30:00Z")).toBe("02.12.2026.");
    expect(formatDateTime("2026-07-01T07:05:00Z")).toBe("01.07.2026. 09:05");
  });
  it("relative day labels", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    expect(formatRelativeDay("2026-12-01T08:02:00Z", now)).toBe("danas 09:02");
    expect(formatRelativeDay("2026-11-30T15:41:00Z", now)).toBe("juče 16:41");
  });
  it("countdown", () => {
    expect(formatCountdown(81960)).toBe("22 h 46 min");
    expect(formatCountdown(1781)).toBe("29:41");
    expect(formatCountdown(-5)).toBe("00:00");
  });
  it("datetime-local round trip across DST", () => {
    expect(belgradeLocalToIso("2026-12-02T03:00")).toBe("2026-12-02T02:00:00.000Z");
    expect(belgradeLocalToIso("2026-07-02T03:00")).toBe("2026-07-02T01:00:00.000Z");
    expect(isoToBelgradeLocal("2026-07-02T01:00:00.000Z")).toBe("2026-07-02T03:00");
    expect(belgradeLocalToIso("garbage")).toBeNull();
  });
});

describe("roles and navigation", () => {
  it("orders roles", () => {
    expect(roleAtLeast("owner", "support")).toBe(true);
    expect(roleAtLeast("reader", "support")).toBe(false);
    expect(roleAtLeast(null, "reader")).toBe(false);
  });
  it("shows each role only its pages", () => {
    expect(adminNavFor("owner").map((n) => n.key)).toHaveLength(9);
    expect(adminNavFor("support").map((n) => n.key)).toEqual(["pregled", "korisnici", "paketi", "tiketi", "dnevnik"]);
    expect(adminNavFor("reader").map((n) => n.key)).toEqual(["pregled", "paketi"]);
    expect(canOpenAdminPage("reader", "tiketi")).toBe(false);
    expect(canOpenAdminPage("reader", "dnevnik")).toBe(false);
    expect(canOpenAdminPage("support", "pristup")).toBe(false);
    expect(deniedAudience("pristup")).toBe("Vlasnik");
    expect(deniedAudience("korisnici")).toBe("Vlasnik i Podrška");
  });
  it("mobile tabs + Još sheet", () => {
    const owner = mobileNavFor("owner");
    expect(owner.tabs.map((n) => n.key)).toEqual(["pregled", "korisnici", "pristup", "dnevnik"]);
    expect(owner.more.map((n) => n.key)).toEqual(["paketi", "odrzavanje", "obavestenja", "tiketi", "admini"]);
    expect(mobileNavFor("reader").tabs.map((n) => n.key)).toEqual(["pregled"]);
  });
});

describe("manual plan + confirm words", () => {
  const now = new Date("2026-12-01T10:00:00Z");
  it("computes end dates", () => {
    expect(manualEndsAt("none", null, now)).toBeNull();
    expect(manualEndsAt("30d", null, now)).toBe("2026-12-31T10:00:00.000Z");
    expect(manualEndsAt("1y", null, now)).toBe("2027-12-01T10:00:00.000Z");
    expect(manualEndsAt("date", "2026-11-01T00:00:00Z", now)).toBe("invalid");
    expect(manualEndsAt("date", null, now)).toBe("invalid");
  });
  it("warns on downgrade below Paddle", () => {
    expect(isDowngradeFromPaddle("starter", "pro")).toBe(true);
    expect(isDowngradeFromPaddle("business", "advanced")).toBe(false);
    expect(isDowngradeFromPaddle("pro", null)).toBe(false);
  });
  it("type-in words are exact", () => {
    expect(confirmWordMatches("maintenance", "ODRŽAVANJE")).toBe(true);
    expect(confirmWordMatches("maintenance", "odrzavanje")).toBe(false);
    expect(confirmWordMatches("suspend", " SUSPENDUJ")).toBe(false);
  });
});

describe("audit filters", () => {
  it("whitelists inputs", () => {
    const q = parseAuditQuery({ q: "x".repeat(300), actor: "not-a-uuid", action: "drop", days: "9999", page: "-3" });
    expect(q).toEqual({ q: "x".repeat(100), actor: null, group: null, days: 30, page: 1 });
    expect(auditQueryString(parseAuditQuery({ action: "manual", days: "7", page: "2" }))).toBe("?action=manual&days=7&page=2");
  });
});
