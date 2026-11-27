import { randomUUID } from "node:crypto";
import { test as base, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const options = { auth: { persistSession: false, autoRefreshToken: false } };

export function localDatabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !service || !["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)) {
    throw new Error("Set the local Supabase URL, anon key and service role key.");
  }
  return { url, anon, admin: createClient(url, service, options) };
}

export function checked<T extends { data: unknown; error: { message: string } | null }>(result: T): NonNullable<T["data"]> {
  if (result.error) throw new Error(result.error.message);
  if (result.data == null) throw new Error("Expected data from Supabase.");
  return result.data;
}

export async function createAccount(plan: "free" | "starter" | "pro" = "free") {
  const { url, anon, admin } = localDatabase();
  const suffix = randomUUID();
  const email = `e2e-${suffix}@example.test`;
  const password = randomUUID();
  const { user } = checked(await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name: "E2E kuvar" },
  }));
  if (!user) throw new Error("No test account returned.");
  if (plan !== "free") {
    checked(await admin.from("subscriptions").insert({
      user_id: user.id,
      paddle_customer_id: `e2e-customer-${suffix}`,
      paddle_subscription_id: `e2e-subscription-${suffix}`,
      status: "active",
      plan_key: plan,
    }).select("id").single());
  }
  const db = createClient(url, anon, options);
  checked(await db.auth.signInWithPassword({ email, password }));
  const venue = checked(await db.from("venues").select("id, workspace_id").eq("owner_id", user.id).single());
  return { email, password, id: user.id, db, venue };
}

export async function signIn(page: Page, account: Awaited<ReturnType<typeof createAccount>>, next: string) {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.locator('input[name="email"]').fill(account.email);
  await page.locator('input[name="password"]').fill(account.password);
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL((url) => url.pathname === next.split("?")[0], { timeout: 60_000 });
}

export const test = base.extend<{ account: Awaited<ReturnType<typeof createAccount>> }>({
  account: async ({}, use) => {
    await use(await createAccount("pro"));
  },
});

export { expect };
