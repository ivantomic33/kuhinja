/**
 * Cloudflare Turnstile configuration shared by the client widget and the
 * server check. CAPTCHA is on only when BOTH keys are set; with just one of
 * them the widget cannot work. Unconfigured is "off" in development and
 * refuses login/register/forgot in production (lib/security/captcha.ts).
 */
export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || "";

export const TURNSTILE_SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** Turnstile `action` names (≤ 32 chars, [a-z0-9_-]); verified server-side. */
export type CaptchaAction = "login" | "register" | "forgot_password";
