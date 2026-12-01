import { cn } from "@/lib/utils/cn";
import { formatDin, formatDinPortion } from "@/lib/utils/format";

/** `portion`: Recepti portion cost, shown with 2 decimals (formatDinPortion). */
export function TableMoney({ value, unit, portion = false }: { value: number; unit?: string; portion?: boolean }) {
  return (
    <span className={cn("money-amount", unit && "money-amount--with-unit")}>
      <span>{portion ? formatDinPortion(value) : formatDin(value)}</span>{" "}
      <span className={unit ? "font-normal text-text-3" : undefined}>
        {unit ? `din/${unit}` : "din"}
      </span>
    </span>
  );
}
