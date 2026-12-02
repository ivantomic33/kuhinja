import { describe, expect, it } from "vitest";
import { allowedOrigins, withCors } from "@/supabase/functions/_shared/cors";

const env = (values: Record<string, string>) => (key: string) => values[key];
const handler = withCors(
  "authorization, content-type",
  async () => Response.json({ ok: true }),
  env({ SITE_URL: "https://kuhinja.example.test/", ALLOWED_ORIGINS: "https://admin.example.test, not a url" }),
);
const request = (method: string, origin?: string) =>
  new Request("https://fn.example.test/send-purchase-order", { method, headers: origin ? { Origin: origin } : {} });

describe("edge function CORS allowlist", () => {
  it("builds origins from SITE_URL and ALLOWED_ORIGINS, ignoring junk", () => {
    expect([...allowedOrigins(env({ SITE_URL: "https://a.example.test/path", ALLOWED_ORIGINS: "ftp://x, ,https://b.example.test" }))]).toEqual([
      "https://b.example.test",
      "https://a.example.test",
    ]);
    expect(allowedOrigins(env({})).size).toBe(0);
    expect(allowedOrigins(env({ CORS_ALLOW_LOCALHOST: "true" })).has("http://localhost:3000")).toBe(true);
  });

  it("echoes an allowlisted origin and never answers with *", async () => {
    const res = await handler(request("POST", "https://kuhinja.example.test"));
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://kuhinja.example.test");
    expect(res.headers.get("Vary")).toBe("Origin");
    expect(await res.json()).toEqual({ ok: true });
  });

  it("refuses preflight and omits the allow-origin header for other sites", async () => {
    const preflight = await handler(request("OPTIONS", "https://evil.example.test"));
    expect(preflight.status).toBe(403);
    expect(preflight.headers.get("Access-Control-Allow-Origin")).toBeNull();
    const res = await handler(request("POST", "https://evil.example.test"));
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("answers an allowed preflight with 204", async () => {
    const preflight = await handler(request("OPTIONS", "https://admin.example.test"));
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("Access-Control-Allow-Headers")).toBe("authorization, content-type");
  });

  it("no edge function still sends a wildcard origin", async () => {
    const { readdirSync, readFileSync, existsSync } = await import("node:fs");
    for (const name of readdirSync("supabase/functions")) {
      const file = `supabase/functions/${name}/index.ts`;
      if (existsSync(file)) expect(readFileSync(file, "utf8"), file).not.toMatch(/Allow-Origin"\s*:\s*"\*"/);
    }
  });
});
