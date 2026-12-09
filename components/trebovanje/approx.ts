import { trebovanjeSr as t } from "@/lib/i18n/trebovanje";
import { formatMoney } from "@/lib/utils/format";

/** "≈ 1.240 din", or "—" when nothing in the sum had a price or quantity (never a misleading "0 din"). */
export function approxDin(total: number): string {
  return total > 0 ? t.approx.replace("{x}", formatMoney(total)) : t.noPrice;
}
