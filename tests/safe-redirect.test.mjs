import assert from "node:assert/strict";
import test from "node:test";
import { safeRedirectPath } from "../lib/auth/safe-redirect.ts";

test("off-site and malformed redirect targets fall back to the default path", () => {
  for (const next of [
    "//evil.com",
    "https://evil.com",
    "http://evil.com/dashboard",
    "/\\evil.com",
    "\\\\evil.com",
    "/%2f%2fevil.com",
    "/%5cevil.com",
    " /dashboard",
    "javascript:alert(1)",
    "dashboard",
    "",
    null,
    undefined,
    "/" + "a".repeat(500),
  ]) {
    assert.equal(safeRedirectPath(next), "/dashboard", String(next));
  }
  assert.equal(safeRedirectPath("//evil.com", "/login"), "/login");
});

test("same-site paths pass through with query and hash", () => {
  assert.equal(safeRedirectPath("/recipes"), "/recipes");
  assert.equal(safeRedirectPath("/billing?checkout=pro#plans"), "/billing?checkout=pro#plans");
});
