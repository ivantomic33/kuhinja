import { createBrowserClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { REMEMBER_COOKIE } from "@/lib/auth/session-policy";
import { getBrowserCookieOptions, mergeSupabaseCookieOptions } from "@/lib/supabase/cookie-options";

type BrowserClient = SupabaseClient<Database>;

let browserClient: BrowserClient | null = null;

/**
 * Shared browser Supabase client (singleton).
 * Avoids recreating GoTrue/realtime state on every call.
 */
export function createClient(): BrowserClient {
  if (browserClient) return browserClient;

  browserClient = createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: getBrowserCookieOptions(),
      // Same as the default document.cookie storage, plus "Zapamti me" off → session cookies.
      cookies: {
        getAll: () => parseCookieHeader(document.cookie).map(({ name, value }) => ({ name, value: value ?? "" })),
        setAll: (cookiesToSet) => {
          const remember = document.cookie.split("; ").includes(`${REMEMBER_COOKIE}=1`);
          cookiesToSet.forEach(({ name, value, options }) => {
            document.cookie = serializeCookieHeader(name, value, mergeSupabaseCookieOptions(options, remember));
          });
        },
      },
    },
    // SSR 0.6 uses the older SupabaseClient generic argument order.
  ) as unknown as BrowserClient;

  return browserClient;
}

/** Drop the singleton after sign-out so the next user gets a fresh client. */
export function resetBrowserClient(): void {
  browserClient = null;
}
