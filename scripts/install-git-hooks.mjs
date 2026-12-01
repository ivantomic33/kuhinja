#!/usr/bin/env node
// `prepare` hook: point git at the committed .githooks/ directory.
// Silently does nothing outside a git work tree (CI, Vercel, tarball installs).
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

if (process.env.CI || !existsSync(".git") || !existsSync(".githooks/pre-commit")) process.exit(0);

try {
  const current = execFileSync("git", ["config", "--get", "core.hooksPath"], { encoding: "utf8" }).trim();
  if (current === ".githooks") process.exit(0);
} catch {
  // not set yet
}

try {
  execFileSync("git", ["config", "core.hooksPath", ".githooks"], { stdio: "ignore" });
  console.log("git hooks: core.hooksPath -> .githooks (pre-commit secret check enabled)");
} catch {
  // git not available: skip, never fail the install
}
