/** Turns workspace alerts into notification rows (no I/O, safe to unit test). */

export type AlertRow = {
  id: string;
  kind: string;
  subject_id: string;
  payload: Record<string, unknown> | null;
  created_at: string;
  read_at: string | null;
};

export type NotificationItem = {
  id: string;
  title: string;
  message: string;
  href: string | null;
  createdAt: string;
  unread: boolean;
};

const MONEY = new Intl.NumberFormat("sr-Latn-RS", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const PERCENT = new Intl.NumberFormat("sr-Latn-RS", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function num(value: unknown): number | null {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function text(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function signedPercent(value: number): string {
  const body = PERCENT.format(Math.abs(value));
  return value > 0 ? `+${body}%` : value < 0 ? `−${body}%` : `${body}%`;
}

export function describeAlert(alert: AlertRow): NotificationItem {
  const p = alert.payload ?? {};
  const base = { id: alert.id, createdAt: alert.created_at, unread: alert.read_at === null };
  switch (alert.kind) {
    case "recipe_cost_change": {
      const name = text(p.recipe_name, "Recept");
      const oldCost = num(p.old_cost);
      const newCost = num(p.new_cost);
      const change = num(p.change_percent);
      const amounts = oldCost !== null && newCost !== null
        ? ` sa ${MONEY.format(oldCost)} na ${MONEY.format(newCost)} RSD po porciji`
        : "";
      return {
        ...base,
        title: "Promena troška recepta",
        message: `${name}: trošak je promenjen${amounts}${change !== null ? ` (${signedPercent(change)})` : ""}.`,
        href: `/recipes/${alert.subject_id}`,
      };
    }
    case "food_cost_over_target": {
      const name = text(p.recipe_name, "Recept");
      const pct = num(p.food_cost_pct);
      const target = num(p.target_food_cost_pct);
      return {
        ...base,
        title: "Food cost iznad cilja",
        message: pct !== null && target !== null
          ? `${name}: food cost je ${PERCENT.format(pct)}% (cilj ${PERCENT.format(target)}%).`
          : `${name}: food cost je iznad cilja.`,
        href: `/recipes/${alert.subject_id}`,
      };
    }
    case "low_stock": {
      const name = text(p.ingredient_name, "Sastojak");
      const current = num(p.current_stock);
      const par = num(p.par_level);
      const unit = text(p.unit, "");
      const qty = (value: number) => (unit ? `${value} ${unit}` : String(value));
      return {
        ...base,
        title: "Niska zaliha",
        message: current !== null && par !== null
          ? `${name}: na stanju ${qty(current)} (minimum ${qty(par)}).`
          : `${name}: zaliha je ispod minimuma.`,
        href: "/skladiste",
      };
    }
    default:
      return { ...base, title: "Obaveštenje", message: "Novo obaveštenje.", href: null };
  }
}

/** Unread first, then newest first. */
export function toNotifications(alerts: readonly AlertRow[]): NotificationItem[] {
  return alerts
    .map(describeAlert)
    .sort((a, b) => Number(b.unread) - Number(a.unread) || b.createdAt.localeCompare(a.createdAt));
}
