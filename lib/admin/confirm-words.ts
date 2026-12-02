/** Type-in words for dangerous switches (exact, case-sensitive — §18 Q8 default). */
export const CONFIRM_WORDS = {
  signup: "REGISTRACIJA",
  login: "PRIJAVA",
  confirmation: "POTVRDA",
  maintenance: "ODRŽAVANJE",
  suspend: "SUSPENDUJ",
  purge: "OBRIŠI",
} as const;

export type ConfirmKey = keyof typeof CONFIRM_WORDS;

export function confirmWordMatches(key: ConfirmKey, typed: string | null | undefined): boolean {
  return typed === CONFIRM_WORDS[key];
}

export const CONFIRMATION_HOURS = [1, 6, 24] as const;
export type ConfirmationHours = (typeof CONFIRMATION_HOURS)[number];
