import { z } from "zod";
import { safeRedirectPath } from "@/lib/auth/safe-redirect";
import * as sr from "@/lib/i18n/sr";
import { registerLegalConsentSchema } from "@/lib/schemas/legal";

const emailField = z
  .string()
  .trim()
  .min(1, sr.auth.errors.required)
  .email(sr.auth.errors.emailInvalid);

/** bcrypt (Supabase Auth) only uses the first 72 bytes. */
const fitsBcrypt = (value: string) => new TextEncoder().encode(value).length <= 72;

/** Sign-in stays lenient so accounts created under the old 8-character rule still work. */
const passwordField = z
  .string()
  .min(1, sr.auth.errors.required)
  .refine(fitsBcrypt, sr.auth.errors.passwordMax);

/** New passwords (register, reset). Keep Supabase Auth's minimum length in sync. */
const newPasswordField = z
  .string()
  .min(1, sr.auth.errors.required)
  .min(12, sr.auth.errors.passwordMin)
  .refine(fitsBcrypt, sr.auth.errors.passwordMax);

export const loginSchema = z
  .object({
    email: emailField,
    password: passwordField,
  })
  .strict();

export const registerSchema = z
  .object({
    email: emailField,
    password: newPasswordField,
    fullName: z.string().trim().min(1, sr.auth.errors.required).max(120),
    venueName: z.string().trim().min(1, sr.auth.errors.required).max(120),
    ...registerLegalConsentSchema.shape,
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: emailField,
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    password: newPasswordField,
    confirmPassword: z.string().min(1, sr.auth.errors.required),
    /** Required by the server unless the session came from a fresh recovery link. */
    currentPassword: z.string().max(200).optional(),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: sr.auth.errors.passwordMismatch,
    path: ["confirmPassword"],
  });

export const googleOAuthInputSchema = z
  .object({
    nextPath: z
      .string()
      .max(500)
      .default("/dashboard")
      .refine((value) => safeRedirectPath(value) === value, "Invalid redirect path"),
  })
  .strict();

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
