import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const ROOT = process.cwd();
const SCAN = ["app", "components", "lib", "supabase/migrations", "supabase/ops", "supabase/functions", "middleware.ts", "docs"];
// SHA-256 of the first owner's address, so the address itself is not in the repo.
const FORBIDDEN_SHA256 = "143411d9210699327103cdd8b3afb43d51a15b400ea14b2cd3019f978a385cf8";
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

function containsOwnerEmail(text: string): boolean {
  for (const match of text.matchAll(EMAIL)) {
    if (createHash("sha256").update(match[0].toLowerCase()).digest("hex") === FORBIDDEN_SHA256) return true;
  }
  return false;
}

function files(target: string, acc: string[] = []): string[] {
  const full = path.join(ROOT, target);
  let stat;
  try {
    stat = statSync(full);
  } catch {
    return acc;
  }
  if (stat.isFile()) return [...acc, full];
  for (const entry of readdirSync(full, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    files(path.join(target, entry.name), acc);
  }
  return acc;
}

it("never hardcodes the first owner's email in code, migrations or ops scripts", () => {
  const hits = SCAN.flatMap((t) => files(t)).filter((f) => /\.(ts|tsx|sql|md|mjs|js)$/.test(f) && containsOwnerEmail(readFileSync(f, "utf8")));
  expect(hits).toEqual([]);
});

it("the detector itself works", () => {
  expect(containsOwnerEmail("owner: someone@example.com")).toBe(false);
});

it("the first-owner script ships with a placeholder that refuses to run", () => {
  const sql = readFileSync(path.join(ROOT, "supabase/ops/first-owner.sql"), "utf8");
  expect(sql).toContain("OWNER_EMAIL@example.com");
});

it("no admin code exposes the service-role key to the browser", () => {
  const client = [...files("components/admin"), ...files("app/(admin)")].filter((f) => /\.(ts|tsx)$/.test(f));
  for (const f of client) {
    const src = readFileSync(f, "utf8");
    expect(src, f).not.toMatch(/SERVICE_ROLE|createAdminClient|NEXT_PUBLIC_[A-Z_]*SECRET/);
  }
});
