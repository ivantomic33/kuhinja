import { describe, expect, it } from "vitest";
import { pluralSr } from "@/lib/i18n/plural";

describe("pluralSr", () => {
  it("picks one / few / many for artikl", () => {
    const form = (n: number) => pluralSr(n, "artikal", "artikla", "artikala");
    expect(form(1)).toBe("artikal");
    expect(form(2)).toBe("artikla");
    expect(form(3)).toBe("artikla");
    expect(form(4)).toBe("artikla");
    expect(form(5)).toBe("artikala");
    expect(form(11)).toBe("artikala");
    expect(form(12)).toBe("artikala");
    expect(form(21)).toBe("artikal");
    expect(form(22)).toBe("artikla");
    expect(form(25)).toBe("artikala");
  });
});
