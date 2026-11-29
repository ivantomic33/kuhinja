import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import LoginPage from "@/app/(auth)/login/page";
import RegisterPage from "@/app/(auth)/register/page";
import { sr } from "@/lib/i18n/sr";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({}),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each([true, false])("offers Google only if Supabase enables it: %s", async (google) => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://auth.example");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-test");
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ external: { google } })));

  for (const page of [await LoginPage({ searchParams: Promise.resolve({}) }), await RegisterPage({ searchParams: Promise.resolve({}) })]) {
    const html = renderToStaticMarkup(page);
    expect(html).toContain('name="email"');
    expect(html).toContain('name="password"');
    expect(html.includes(sr.auth.continueWithGoogle)).toBe(google);
  }
});
