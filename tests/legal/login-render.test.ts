import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import LoginPage from "@/app/(auth)/login/page";
import { sr } from "@/lib/i18n/sr";

vi.mock("@/lib/auth/google-enabled", () => ({ isGoogleSignInEnabled: async () => false }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({}),
  // Reproduce the client-render bailout during static rendering.
  useSearchParams: () => { throw new Error("Search params require client rendering"); },
}));

it.each(["consent", "callback"])("renders login fields and %s retry feedback on the server", async (retry) => {
  const props = { searchParams: Promise.resolve({ [retry]: "retry" }) };
  const html = renderToStaticMarkup(await LoginPage(props));
  expect(html).toContain('name="email"');
  expect(html).toContain('name="password"');
  expect(html).toContain(retry === "consent" ? sr.auth.errors.legalConsentRetryLogin : sr.auth.errors.callbackRetryLogin);
});

it("preserves the first checkout return parameter in the registration link", async () => {
  const checkout = "/checkout?plan_key=pro&interval=monthly";
  const html = renderToStaticMarkup(await LoginPage({
    searchParams: Promise.resolve({ next: [checkout, "//untrusted.example"] }),
  }));
  expect(html).toContain(`/register?next=${encodeURIComponent(checkout)}`);
});
