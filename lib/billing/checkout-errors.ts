import * as sr from "@/lib/i18n/sr";

export function checkoutErrorMessage(code?: string) {
  if (!code || code === "1") return sr.marketing.landing.checkoutError;
  const messages = sr.billing.checkoutErrors as Record<string, string>;
  return messages[code] ?? sr.billing.checkoutError;
}
