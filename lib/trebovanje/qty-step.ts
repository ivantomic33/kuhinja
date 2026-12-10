/** Quantity stepper math for the trebovanje list (pure, no imports, so node:test can load it). */

/** One − / + press: 100 g/ml, ½ kg/l, 1 kom/pak (and any other unit). */
export function stepFor(unit: string): number {
  const u = unit.trim().toLowerCase();
  if (u === "g" || u === "ml") return 100;
  if (u === "kg" || u === "l") return 0.5;
  return 1;
}

/** Snap to the next step multiple in `dir`, never below 0 (0,06 kg + → 0,5; − → 0). */
export function stepQty(qty: number, unit: string, dir: 1 | -1): number {
  const step = stepFor(unit);
  const q = Number.isFinite(qty) ? Math.max(0, qty) : 0;
  const k = q / step;
  // Epsilon so 1.5 / 0.5 = 3.0000000004 still counts as on a step.
  const onStep = Math.abs(k - Math.round(k)) < 1e-9;
  const base = onStep ? Math.round(k) : dir > 0 ? Math.floor(k) : Math.ceil(k);
  return Math.max(0, Math.round((base + dir) * step * 1000) / 1000);
}
