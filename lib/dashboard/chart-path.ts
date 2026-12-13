export type ChartPoint = { x: number; y: number };

/**
 * SVG path through the points as a monotone cubic curve: smooth like the
 * design-01 chart, but never bends past a data point (no dip below 0).
 * Tangents are the harmonic mean of the neighbouring slopes (0 at a peak/valley).
 */
export function smoothPath(points: readonly ChartPoint[]): string {
  if (points.length === 0) return "";
  const first = points[0]!;
  if (points.length < 3) return points.map((p, i) => `${i ? "L" : "M"}${p.x},${p.y}`).join(" ");
  const slopes = points.slice(1).map((p, i) => (p.y - points[i]!.y) / (p.x - points[i]!.x || 1));
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0]!;
    if (i === points.length - 1) return slopes[i - 1]!;
    const a = slopes[i - 1]!;
    const b = slopes[i]!;
    return a * b <= 0 ? 0 : 2 / (1 / a + 1 / b);
  });
  let d = `M${first.x},${first.y}`;
  for (let i = 1; i < points.length; i++) {
    const p0 = points[i - 1]!;
    const p1 = points[i]!;
    const h = (p1.x - p0.x) / 3;
    d += ` C${p0.x + h},${p0.y + tangents[i - 1]! * h} ${p1.x - h},${p1.y - tangents[i]! * h} ${p1.x},${p1.y}`;
  }
  return d;
}
