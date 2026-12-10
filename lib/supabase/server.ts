import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { cache } from "react";
import { REMEMBER_COOKIE } from "@/lib/auth/session-policy";
import { getSupabaseCookieOptions, mergeSupabaseCookieOptions } from "@/lib/supabase/cookie-options";

/**
 * One Supabase server client per request (React cache).
 * Dedupes cookie reads and client construction across layout + pages.
 */
export const createClient = cache(async () => {
  const cookieStore = await cookies();

  // Untyped client avoids brittle generated-table inference (`never` rows)
  // while still using the SSR cookie adapter correctly.
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: getSupabaseCookieOptions(),
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          try {
            const remember = cookieStore.get(REMEMBER_COOKIE)?.value === "1";
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, mergeSupabaseCookieOptions(options, remember));
            });
          } catch {
            // setAll can be called from a Server Component where cookies
            // are read-only. This can be ignored when the middleware
            // refreshes the user session.
          }
        },
      },
    }
  );
});

/**
 * Cookie-free anon client for public, token-gated RPCs. Safe to call during
 * static rendering (ISR) because it never touches `cookies()` or `headers()`.
 */
export const createAnonClient = cache(() => {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
});

/** Identity for RLS-protected pages. GoTrue verifies the JWT or falls back to Auth. */
export const getServerUser = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub || claims.role !== "authenticated") return null;
  return { id: claims.sub, email: claims.email, user_metadata: claims.user_metadata, app_metadata: claims.app_metadata, amr: claims.amr, aal: claims.aal, mfa_enrolled: claims.mfa_enrolled as unknown };
});
