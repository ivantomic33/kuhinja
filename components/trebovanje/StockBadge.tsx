import { Badge } from "@/components/ui/Badge";
import { Tooltip } from "@/components/ui/Tooltip";
import { trebovanjeSr as t } from "@/lib/i18n/trebovanje";
import { formatQty } from "@/lib/stock/math";

/** Stock on hand as a badge. Amber only for a negative balance (a bookkeeping problem); red is kept for the urgent dot. */
export function StockBadge({ onHand, min, unit }: { onHand: number | null; min: number | null; unit: string }) {
  if (onHand == null) return null;
  const qty = (v: number) => `${formatQty(v)} ${unit}`;

  if (onHand < 0) {
    return (
      <Tooltip content={t.stockMinusHint}>
        {/* tabIndex: keyboard users can reach the explanation too. */}
        <Badge variant="warning" appearance="outline" size="sm" tabIndex={0} className="treb-badge cursor-help">
          {t.stockMinus.replace("{x}", qty(Math.abs(onHand)))}
        </Badge>
      </Tooltip>
    );
  }
  if (onHand === 0) {
    return <Badge variant="secondary" appearance="outline" size="sm" className="treb-badge">{t.stockNone}</Badge>;
  }
  const label = t.stockOnHand.replace("{x}", qty(onHand));
  if (min && onHand < min) {
    return (
      <Tooltip content={t.stockLowHint.replace("{min}", qty(min))}>
        <Badge variant="secondary" appearance="outline" size="sm" tabIndex={0} className="treb-badge cursor-help">{label}</Badge>
      </Tooltip>
    );
  }
  return <Badge variant="secondary" appearance="outline" size="sm" className="treb-badge">{label}</Badge>;
}
