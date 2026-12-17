import type { Point } from '@/lib/pedagogie/lumiere';

/**
 * A soft line that never goes past its own points: flat at each of its tops, its bottoms and its two ends, and always going
 * one way between two points. What it skims, it never crosses ; where it is flat, it stays flat.
 */
const n = (v: number) => Number(v.toFixed(2));

/** The slope at each point: none where the line turns, the harmonic mean of its two sides elsewhere. */
function pentes(points: readonly Point[]): number[] {
  const cotes = points.slice(1).map(([x, y], i) => (y - points[i]![1]) / (x - points[i]![0]));
  return points.map((_, i) => {
    const avant = cotes[i - 1] ?? 0;
    const apres = cotes[i] ?? 0;
    return avant * apres > 0 ? (2 * avant * apres) / (avant + apres) : 0;
  });
}

export function souple(points: readonly Point[]): string {
  const m = pentes(points);
  return points
    .map(([x, y], i) => {
      const avant = points[i - 1];
      if (!avant) return `M${n(x)} ${n(y)}`;
      const tiers = (x - avant[0]) / 3;
      return `C${n(avant[0] + tiers)} ${n(avant[1] + m[i - 1]! * tiers)} ${n(x - tiers)} ${n(y - m[i]! * tiers)} ${n(x)} ${n(y)}`;
    })
    .join('');
}

/** The ground between that line and a level, closed ; '' without a line. */
export function sous(points: readonly Point[], sol: number): string {
  const premier = points[0];
  const dernier = points[points.length - 1];
  if (!premier || !dernier) return '';
  return `${souple(points)}L${n(dernier[0])} ${n(sol)}L${n(premier[0])} ${n(sol)}Z`;
}
