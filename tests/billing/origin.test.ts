import { expect, it } from "vitest";
import { POST as cancellation } from "@/app/api/billing/cancellation/route";
import { POST as changePlan } from "@/app/api/billing/change-plan/route";
import { POST as portal } from "@/app/api/billing/portal/route";
import { POST as transaction } from "@/app/api/billing/transaction/route";

const routes = [
  {
    name: "transaction",
    POST: transaction,
    url: "https://treuplate.example/api/billing/transaction",
    error: { error: "FORBIDDEN" },
  },
  {
    name: "portal",
    POST: portal,
    url: "https://treuplate.example/api/billing/portal",
    error: { error: "FORBIDDEN" },
  },
  {
    name: "cancellation",
    POST: cancellation,
    url: "https://treuplate.example/api/billing/cancellation",
    error: { error: { code: "FORBIDDEN" } },
  },
  {
    name: "change-plan",
    POST: changePlan,
    url: "https://treuplate.example/api/billing/change-plan",
    error: { error: { code: "FORBIDDEN" } },
  },
] as const;

function post(url: string, origin?: string) {
  const headers = new Headers({ "content-type": "application/json" });
  if (origin) headers.set("Origin", origin);
  return new Request(url, { method: "POST", body: "{}", headers });
}

for (const route of routes) {
  it(`${route.name} rejects a missing Origin`, async () => {
    const response = await route.POST(post(route.url));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual(route.error);
  });

  it(`${route.name} rejects a mismatched Origin`, async () => {
    const response = await route.POST(post(route.url, "https://evil.example"));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual(route.error);
  });
}
