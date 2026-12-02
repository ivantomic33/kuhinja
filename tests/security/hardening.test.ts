import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { headers, updateIngredient, updateRecipe } = vi.hoisted(() => ({
  headers: vi.fn(),
  updateIngredient: vi.fn(),
  updateRecipe: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/domain/versioned-update", () => ({
  updateIngredientVersionedAction: updateIngredient,
  updateRecipeVersionedAction: updateRecipe,
}));

import { PATCH } from "@/app/api/versioned-update/route";
import { requestMeta } from "@/lib/admin/guard";
import { authOrigin } from "@/lib/auth/origin";
import { INTERNAL_ERROR_MESSAGE, internalError } from "@/lib/server/action";
import { secretsMatch } from "@/supabase/functions/_shared/secret";

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://kuhinja.example.test");
});
afterEach(() => vi.unstubAllEnvs());

describe("#12 /api/versioned-update checks Origin", () => {
  const patch = (extra: Record<string, string>) =>
    PATCH(new Request("http://app.example.test/api/versioned-update", {
      method: "PATCH",
      headers: { host: "app.example.test", "content-type": "application/json", ...extra },
      body: JSON.stringify({ resource: "ingredients", input: {} }),
    }));

  it("rejects requests without or with a foreign Origin", async () => {
    expect((await patch({})).status).toBe(403);
    expect((await patch({ origin: "https://evil.example.test" })).status).toBe(403);
    expect(updateIngredient).not.toHaveBeenCalled();
  });

  it("lets same-origin requests through", async () => {
    updateIngredient.mockResolvedValue({ data: { ok: true } });
    expect((await patch({ origin: "http://app.example.test" })).status).toBe(200);
    expect(updateIngredient).toHaveBeenCalledOnce();
  });
});

describe("#13 database errors stay on the server", () => {
  it("internalError logs details and returns a generic message", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = internalError("test", { code: "23505", message: 'duplicate key value violates unique constraint "suppliers_name_key"' });
    expect(result).toEqual({ error: { code: "INTERNAL_ERROR", message: INTERNAL_ERROR_MESSAGE } });
    expect(log).toHaveBeenCalledWith("[test]", "23505", expect.stringContaining("suppliers_name_key"));
    log.mockRestore();
  });

  it("no server action or API route returns a raw .message as INTERNAL_ERROR", () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const file = path.join(dir, name);
        if (statSync(file).isDirectory()) walk(file);
        else if (/\.ts$/.test(name) && !/\.test\.ts$/.test(name)) {
          const text = readFileSync(file, "utf8");
          if (/actionError\("INTERNAL_ERROR",\s*\w+\.message/.test(text)
            || /code: "INTERNAL_ERROR", message: \w+\.message/.test(text)) offenders.push(file);
        }
      }
    };
    walk("lib");
    walk("app/api");
    expect(offenders).toEqual([]);
  });
});

describe("#14 shared secrets are compared in constant time", () => {
  it("matches only identical, non-empty secrets", async () => {
    expect(await secretsMatch("s3cret-value", "s3cret-value")).toBe(true);
    expect(await secretsMatch("s3cret-valuX", "s3cret-value")).toBe(false);
    expect(await secretsMatch("s3cret", "s3cret-value")).toBe(false);
    expect(await secretsMatch("", "")).toBe(false);
    expect(await secretsMatch(null, "s3cret-value")).toBe(false);
  });

  it("digest-food-cost no longer uses !== on the secret", () => {
    const source = readFileSync("supabase/functions/digest-food-cost/index.ts", "utf8");
    expect(source).toContain("secretsMatch(provided, expected)");
    expect(source).not.toMatch(/provided !== expected/);
  });
});

describe("#15 authOrigin never echoes an arbitrary host in production", () => {
  beforeEach(() => vi.stubEnv("NODE_ENV", "production"));

  it("uses the public site for unknown hosts", () => {
    const h = new Headers({ host: "evil.example.test" });
    expect(authOrigin(h, "https://evil.example.test")).toBe("https://kuhinja.example.test");
  });

  it("keeps this deployment's own Vercel preview URL", () => {
    vi.stubEnv("VERCEL_URL", "kuhinja-abc123.vercel.app");
    const h = new Headers({ host: "kuhinja-abc123.vercel.app" });
    expect(authOrigin(h, "https://kuhinja-abc123.vercel.app")).toBe("https://kuhinja-abc123.vercel.app");
    expect(authOrigin(h, "http://kuhinja-abc123.vercel.app")).toBe("https://kuhinja.example.test");
  });

  it("keeps the request origin outside production (LAN dev, tests)", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(authOrigin(new Headers({ host: "192.168.1.20:3000" }), "http://192.168.1.20:3000")).toBe("http://192.168.1.20:3000");
  });

  it("still supports the configured site and localhost", () => {
    expect(authOrigin(new Headers({ host: "kuhinja.example.test" }), "https://kuhinja.example.test")).toBe("https://kuhinja.example.test");
    expect(authOrigin(new Headers({ host: "localhost:3001" }), "http://localhost:3001")).toBe("http://localhost:3001");
  });
});

describe("#16 audit IP prefers the platform header", () => {
  it("uses x-real-ip over a client-supplied X-Forwarded-For", async () => {
    headers.mockResolvedValue(new Headers({ "x-forwarded-for": "198.51.100.66, 10.0.0.1", "x-real-ip": "203.0.113.7" }));
    expect((await requestMeta()).ip).toBe("203.0.113.7");
  });

  it("falls back to the first forwarded hop and rejects junk", async () => {
    headers.mockResolvedValue(new Headers({ "x-forwarded-for": "198.51.100.66, 10.0.0.1" }));
    expect((await requestMeta()).ip).toBe("198.51.100.66");
    headers.mockResolvedValue(new Headers({ "x-forwarded-for": "<script>" }));
    expect((await requestMeta()).ip).toBeNull();
  });
});

describe("#23 anonymous settings read does not write", () => {
  const sql = readFileSync("supabase/migrations/20261231140000_public_settings_readonly.sql", "utf8");
  const start = sql.indexOf("function public.app_public_settings()");
  const body = sql.slice(start, sql.indexOf("$fn$;", start));

  it("repairs the stored row only for app admins", () => {
    const guarded = body.indexOf("public.is_app_admin() then");
    const repair = body.indexOf("perform public.app_settings_repair()");
    expect(guarded).toBeGreaterThan(-1);
    expect(repair).toBeGreaterThan(guarded);
    expect(body.match(/app_settings_repair/g)).toHaveLength(1);
    expect(body).not.toMatch(/\b(update|insert|delete)\b/i);
  });

  it("applies expired switches in the returned values and keeps grants", () => {
    expect(body).toContain("not coalesce(s.maintenance_auto_off_at <= v_now, false)");
    expect(body).toContain("or coalesce(s.email_confirmation_resume_at <= v_now, false)");
    expect(sql).toMatch(/revoke all on function public\.app_settings_repair\(\) from public, anon, authenticated, service_role/);
    expect(sql).toMatch(/grant execute on function public\.app_public_settings\(\) to anon, authenticated, service_role/);
  });
});
