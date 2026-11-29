import { describe, expect, it } from "vitest";
import { detectPosFileKind, isLegacyXlsFile } from "@/lib/pos-import/file-kind";

describe("detectPosFileKind", () => {
  it("prefers .xlsx over a legacy Excel MIME", () => {
    expect(
      detectPosFileKind(
        "izvestaj.xlsx",
        "application/vnd.ms-excel",
      ),
    ).toBe("xlsx");
  });

  it("detects legacy .xls by extension regardless of case", () => {
    expect(detectPosFileKind("old.xls")).toBe("xls");
    expect(detectPosFileKind("OLD.XLS")).toBe("xls");
    expect(
      detectPosFileKind("promet.xls", "application/vnd.ms-excel"),
    ).toBe("xls");
  });

  it("does not treat .xlsx as .xls", () => {
    expect(detectPosFileKind("izvestaj.xlsx")).toBe("xlsx");
    expect(isLegacyXlsFile("izvestaj.xlsx")).toBe(false);
    expect(isLegacyXlsFile("old.xls")).toBe(true);
  });

  it("detects csv and unknown types", () => {
    expect(detectPosFileKind("dnevni.csv", "text/csv")).toBe("csv");
    expect(detectPosFileKind("notes.txt")).toBe("csv");
    expect(detectPosFileKind("scan.pdf", "application/pdf")).toBe("unknown");
  });
});
