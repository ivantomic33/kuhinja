export const ADMIN_INVITE_PATH = "/admin/pozivnica";

export function isAdminInviteToken(token: unknown): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{40,64}$/.test(token);
}
