import type { ActionErrorCode } from "@/lib/server/action";

/** Map definer RPC errors (raise … 'ADMIN_*') to action codes + Serbian copy. */
const MESSAGES: Record<string, { code: ActionErrorCode; message: string }> = {
  ADMIN_UNAUTHORIZED: { code: "UNAUTHORIZED", message: "Prijavi se ponovo." },
  ADMIN_FORBIDDEN: { code: "FORBIDDEN", message: "Tvoja uloga ne može ovo da uradi." },
  ADMIN_MFA_REQUIRED: { code: "FORBIDDEN", message: "Uključi dvofaktorsku potvrdu (2FA)." },
  ADMIN_STEP_UP_REQUIRED: { code: "STEP_UP_REQUIRED", message: "Potvrdi kod iz aplikacije za 2FA pa ponovi." },
  ADMIN_REASON_REQUIRED: { code: "VALIDATION_ERROR", message: "Razlog je obavezan." },
  ADMIN_SELF_ROLE_CHANGE: { code: "FORBIDDEN", message: "Sebi ne možeš da menjaš ulogu." },
  ADMIN_LAST_OWNER: { code: "FORBIDDEN", message: "Mora da ostane bar jedan Vlasnik." },
  ADMIN_INVALID_DURATION: { code: "VALIDATION_ERROR", message: "Trajanje može biti 1 h, 6 h ili 24 h." },
  ADMIN_INVALID_INPUT: { code: "VALIDATION_ERROR", message: "Proveri unos." },
  ADMIN_NOT_FOUND: { code: "NOT_FOUND", message: "Nalog nije pronađen." },
  ADMIN_TARGET_IS_ADMIN: { code: "FORBIDDEN", message: "Admin nalog se ne suspenduje ovde." },
  ADMIN_SELF_SUSPEND: { code: "FORBIDDEN", message: "Ne možeš da suspenduješ svoj nalog." },
  ADMIN_INVITE_INVALID: { code: "NOT_FOUND", message: "Poziv nije važeći, istekao je ili je poslat na drugi email." },
  ADMIN_INVALID_ROLE: { code: "VALIDATION_ERROR", message: "Nepoznata uloga." },
  ADMIN_IMMUTABLE_USER: { code: "FORBIDDEN", message: "Admin nalog se ne prenosi na drugog korisnika." },
  ADMIN_AUTO_OFF_REQUIRED: { code: "VALIDATION_ERROR", message: "Upiši kada se održavanje samo isključuje." },
  ADMIN_AUTO_OFF_PAST: { code: "VALIDATION_ERROR", message: "Vreme automatskog isključivanja mora biti u budućnosti." },
  ADMIN_UNKNOWN_ACTION: { code: "VALIDATION_ERROR", message: "Nepoznata akcija." },
  ADMIN_ALREADY_ADMIN: { code: "VALIDATION_ERROR", message: "Ova osoba je već admin." },
  ADMIN_BULK_LIMIT: { code: "VALIDATION_ERROR", message: "Izaberi od 1 do 50 naloga." },
  ADMIN_DELETE_ADMIN: { code: "FORBIDDEN", message: "Admin nalog (ni svoj) se ne briše ovde." },
  ADMIN_CONFIRM_MISMATCH: { code: "VALIDATION_ERROR", message: "Email za potvrdu se ne poklapa." },
  MANUAL_GRANT_OVERLAP: { code: "VERSION_CONFLICT", message: "Već postoji ručni paket za taj period." },
};

export function adminRpcError(error: { message?: string; code?: string } | null | undefined): {
  code: ActionErrorCode;
  message: string;
} {
  const raw = String(error?.message ?? "");
  const key = Object.keys(MESSAGES).find((k) => raw.includes(k));
  if (key) return MESSAGES[key];
  if (error?.code === "42501") return MESSAGES.ADMIN_FORBIDDEN;
  if (error?.code === "23514" || error?.code === "22023" || error?.code === "22P02") return MESSAGES.ADMIN_INVALID_INPUT;
  return { code: "INTERNAL_ERROR", message: "Nije uspelo. Pokušaj ponovo." };
}
