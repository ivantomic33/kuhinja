import { NextResponse, type NextRequest } from "next/server";
import { unsubscribeSecret, withdrawMarketingConsent } from "@/lib/email/marketing";
import { verifyUnsubscribeToken } from "@/lib/email/unsubscribe-token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function page(title: string, body: string, status = 200) {
  const html = `<!doctype html><html lang="sr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head><body style="font-family:system-ui,sans-serif;background:#0b0b0e;color:#fafafa;display:grid;place-items:center;min-height:100vh;margin:0"><main style="max-width:420px;padding:24px;text-align:center"><h1 style="font-size:22px">${title}</h1>${body}</main></body></html>`;
  return new NextResponse(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}

function userFrom(token: string | null) {
  try {
    return verifyUnsubscribeToken(token, unsubscribeSecret());
  } catch (error) {
    console.error("[email-unsubscribe]", error instanceof Error ? error.message : "UNKNOWN_ERROR");
    return null;
  }
}

const invalid = () => page("Link nije ispravan", "<p>Odjavi se u aplikaciji: Podešavanja → Moj nalog.</p>", 400);

/** GET only shows a button: mail scanners prefetch links and must not unsubscribe anyone. */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("t");
  const userId = userFrom(token);
  if (!userId) return invalid();
  // Token is re-built from the verified parts, so only [0-9a-f-._A-Za-z] reaches the HTML.
  const safeToken = encodeURIComponent(token!);
  return page(
    "Odjava sa novosti i ponuda",
    `<p>Više nećeš dobijati mejlove sa novostima i ponudama. Računi i bezbednosna obaveštenja i dalje stižu.</p><form method="post" action="/api/email/unsubscribe?t=${safeToken}"><button type="submit" style="background:#ff6b35;color:#0b0b0e;border:0;border-radius:999px;padding:12px 24px;font-weight:600;cursor:pointer">Odjavi me</button></form>`,
  );
}

/** Form button and RFC 8058 one-click (mail client POSTs "List-Unsubscribe=One-Click"). */
export async function POST(request: NextRequest) {
  const userId = userFrom(request.nextUrl.searchParams.get("t"));
  if (!userId) return invalid();
  try {
    await withdrawMarketingConsent(userId);
  } catch (error) {
    console.error("[email-unsubscribe]", error instanceof Error ? error.message : "UNKNOWN_ERROR");
    return page("Odjava nije uspela", "<p>Pokušaj ponovo za minut ili se odjavi u aplikaciji: Podešavanja → Moj nalog.</p>", 500);
  }
  return page("Odjavljen si", "<p>Više nećeš dobijati novosti i ponude. Možeš ponovo da ih uključiš u Podešavanja → Moj nalog.</p>");
}
