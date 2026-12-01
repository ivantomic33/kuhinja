#!/usr/bin/env node
// Pre-commit secret check: runs secretlint on the files staged for commit.
// Secrets are masked in the output (secretlint default; never pass --no-maskSecrets).
// .env.local / .env*.local are excluded via .gitignore and .secretlintignore.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const staged = execFileSync(
  "git",
  ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"],
  { encoding: "utf8" },
)
  .split("\0")
  .filter(Boolean)
  .filter((file) => !/(^|\/)\.env(\..*)?\.local$/.test(file));

if (staged.length === 0) process.exit(0);

const bin = path.join(process.cwd(), "node_modules", "secretlint", "bin", "secretlint.js");
if (!existsSync(bin)) {
  console.error("secretlint is not installed; run `pnpm install` first.");
  process.exit(1);
}

let failed = false;
for (let i = 0; i < staged.length; i += 100) {
  const chunk = staged.slice(i, i + 100);
  const result = spawnSync(process.execPath, [bin, "--no-glob", ...chunk], { stdio: "inherit" });
  if (result.status !== 0) failed = true;
}

if (failed) {
  console.error(
    "\nsecretlint found a possible secret in staged files. Remove it (and rotate it if it was ever pushed) before committing.",
  );
  process.exit(1);
}
