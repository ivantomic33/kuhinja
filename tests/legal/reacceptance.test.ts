import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { FAQ_VERSION, LEGAL_VERSIONS, REQUIRED_CONSENT_DOCUMENTS } from "@/lib/legal/versions";
import { sr } from "@/lib/i18n/sr";

// Re-acceptance after a terms/privacy version bump (ti-form revision 0.2.0 → 0.3.0).
const { consentRows, user } = vi.hoisted(() => ({
  consentRows: { data: [] as { document: string; version: string }[], error: null as null | { code: string } },
  user: { current: { id: "u1", email: "sef@example.com", app_metadata: { provider: "email" }, user_metadata: {} } as Record<string, unknown> },
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => { throw new Error(`REDIRECT ${path}`); },
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => {
      if (table !== "legal_consents") throw new Error(`unexpected table ${table}`);
      const query = { select: () => query, eq: () => query, in: async () => consentRows };
      return query;
    },
  }),
}));
vi.mock("@/lib/auth/require-user", () => ({ requireUser: async () => user.current }));
vi.mock("@/lib/legal/actions", () => ({ recordLegalConsent: vi.fn() }));
vi.mock("@/lib/query/provider", () => ({ AppQueryProvider: ({ children }: { children: unknown }) => children }));
vi.mock("@/components/auth/SignOutButton", () => ({ SignOutButton: () => null }));

const current = () => [
  { document: "terms", version: LEGAL_VERSIONS.terms.version },
  { document: "privacy", version: LEGAL_VERSIONS.privacy.version },
];
const old = [{ document: "terms", version: "0.2.0-draft" }, { document: "privacy", version: "0.2.0-draft" }];

beforeEach(() => {
  consentRows.data = [];
  consentRows.error = null;
  user.current = { id: "u1", email: "sef@example.com", app_metadata: { provider: "email" }, user_metadata: {} };
});

it("bumped terms and privacy past the version everyone accepted before", () => {
  expect(LEGAL_VERSIONS.terms.version).toBe("0.3.0-draft");
  expect(LEGAL_VERSIONS.privacy.version).toBe("0.3.0-draft");
  expect(LEGAL_VERSIONS.terms.lastUpdated).toBe("2026-12-01");
  // FAQ ti-form revision (QA r3 NOVO-5) is versioned but never part of the acceptance gate.
  expect(FAQ_VERSION.version).toBe("0.3.0-draft");
  expect(FAQ_VERSION.lastUpdated).toBe("2026-12-01");
  expect([...REQUIRED_CONSENT_DOCUMENTS]).toEqual(["terms", "privacy"]);
});

it("treats older accepted versions as outdated, not as accepted", async () => {
  const { requiredConsentStatus } = await import("@/lib/legal/consent");
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  consentRows.data = current();
  await expect(requiredConsentStatus(supabase, "u1")).resolves.toEqual({ current: true, previous: false });
  consentRows.data = old;
  await expect(requiredConsentStatus(supabase, "u1")).resolves.toEqual({ current: false, previous: true });
  consentRows.data = [{ document: "terms", version: LEGAL_VERSIONS.terms.version }, old[1]!];
  await expect(requiredConsentStatus(supabase, "u1")).resolves.toEqual({ current: false, previous: true });
  consentRows.data = [];
  await expect(requiredConsentStatus(supabase, "u1")).resolves.toEqual({ current: false, previous: false });
  consentRows.error = { code: "42501" };
  await expect(requiredConsentStatus(supabase, "u1")).rejects.toThrow("Could not check required legal consents.");
});

it("sends every signed-in user (email or Google) with outdated consent from the app shell to the accept page", async () => {
  const { default: ProtectedAppShell } = await import("@/components/layout/ProtectedAppShell");
  consentRows.data = old;
  await expect(ProtectedAppShell({ children: "x" })).rejects.toThrow("REDIRECT /auth/legal-consent");
  user.current = { ...user.current, app_metadata: { provider: "google" } };
  await expect(ProtectedAppShell({ children: "x" })).rejects.toThrow("REDIRECT /auth/legal-consent");
});

it("shows the update notice on the accept page for re-acceptance and returns to the app once accepted (no loop)", async () => {
  const { default: LegalConsentPage } = await import("@/app/(auth)/auth/legal-consent/page");
  consentRows.data = old;
  const html = renderToStaticMarkup(await LegalConsentPage({ searchParams: Promise.resolve({ next: "/recepti" }) }));
  expect(html).toContain(sr.auth.legalConsentUpdated);
  expect(html).toContain(sr.auth.acceptTerms);

  consentRows.data = [];
  const first = renderToStaticMarkup(await LegalConsentPage({ searchParams: Promise.resolve({}) }));
  expect(first).not.toContain(sr.auth.legalConsentUpdated);

  consentRows.data = current();
  // Accepted → straight back to the app (or the checkout that sent the user here).
  await expect(LegalConsentPage({ searchParams: Promise.resolve({}) })).rejects.toThrow("REDIRECT /dashboard");
  const checkout = "/checkout?plan_key=starter&interval=yearly";
  await expect(LegalConsentPage({ searchParams: Promise.resolve({ next: checkout }) })).rejects.toThrow(`REDIRECT ${checkout}`);
  await expect(LegalConsentPage({ searchParams: Promise.resolve({ next: "//evil.example" }) })).rejects.toThrow("REDIRECT /dashboard");
});

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

it("keeps API, cron and webhook routes and the accept page itself outside the consent gate", () => {
  const gated = files("app").filter((path) => {
    const source = readFileSync(path, "utf8");
    return /ProtectedAppShell|hasRequiredConsents/.test(source);
  });
  expect(gated.filter((path) => path.startsWith(join("app", "api")))).toEqual([]);
  expect(gated.some((path) => path.includes("legal-consent"))).toBe(false);
  expect(gated).toContain(join("app", "(app)", "layout.tsx"));
});
