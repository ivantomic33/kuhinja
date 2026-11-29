import { describe, expect, it } from "vitest";
import { assertSameOrigin } from "@/lib/security/origin";

describe("assertSameOrigin", () => {
  it("requires Origin and exact match", () => {
    const url = "https://app.treuplate.rs/api/pos-import/parse";
    expect(
      assertSameOrigin(
        new Request(url, { headers: { Origin: "https://app.treuplate.rs" } }),
      ),
    ).toBe(true);
    expect(
      assertSameOrigin(
        new Request(url, { headers: { Origin: "https://evil.example" } }),
      ),
    ).toBe(false);
    expect(assertSameOrigin(new Request(url))).toBe(false);
  });
});
