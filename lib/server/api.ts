import { requireActionUser, type ActionErrorBody } from "@/lib/server/action";
import { EXPORT_USER_LIMIT, hitRateLimit, type RateLimitRule } from "@/lib/security/rate-limit";
import { readBodyText, RequestBodyTooLarge } from "@/lib/security/body-size";

export const API_USER_LIMIT: RateLimitRule = {
  bucket: "api:user", limit: 120, windowSeconds: 60, failClosed: true,
};

export function actionHttpStatus(error: Pick<ActionErrorBody, "code" | "status">): number {
  return error.status ?? {
    UNAUTHORIZED: 401, FORBIDDEN: 403, VALIDATION_ERROR: 400, NOT_FOUND: 404,
    UPGRADE_REQUIRED: 402, VERSION_CONFLICT: 409, LIMIT_REACHED: 409,
    RATE_LIMITED: 429, STEP_UP_REQUIRED: 403, INTERNAL_ERROR: 500,
  }[error.code];
}

/** Distributed, per-account protection for authenticated HTTP endpoints. */
export async function requireApiUser() {
  const auth = await requireActionUser();
  if ("error" in auth) return auth;
  if (!(await hitRateLimit(API_USER_LIMIT, auth.user.id))) {
    return { error: { code: "RATE_LIMITED" as const, message: "Previše zahteva. Pokušaj ponovo za minut.", status: 429 } };
  }
  return auth;
}

/** requireApiUser plus the per-user export budget (EXPORT_USER_LIMIT). */
export async function requireExportUser() {
  const auth = await requireApiUser();
  if ("error" in auth) return auth;
  if (!(await hitRateLimit(EXPORT_USER_LIMIT, auth.user.id))) {
    return {
      error: {
        code: "RATE_LIMITED" as const,
        message: "Previše izvoza za kratko vreme. Pokušaj ponovo za nekoliko minuta.",
        status: 429,
      },
    };
  }
  return auth;
}

export function withApiErrors<Args extends unknown[]>(handler: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (error) {
      console.error("[api]", error instanceof Error ? error.message : "Request failed");
      return Response.json({ error: { code: "INTERNAL_ERROR", message: "Internal error." } }, {
        status: 500, headers: { "Cache-Control": "private, no-store" },
      });
    }
  };
}

/** Keep malformed JSON on each route's existing validation path. */
export async function readJsonBody(request: Request, maxBytes = 64 * 1024): Promise<
  { data: unknown } | { response: Response }
> {
  try {
    const text = await readBodyText(request, maxBytes);
    return { data: JSON.parse(text) as unknown };
  } catch (error) {
    if (error instanceof RequestBodyTooLarge) {
      return { response: Response.json({ error: { code: "TOO_LARGE", message: "Request body too large." } }, { status: 413 }) };
    }
    return { data: null };
  }
}
