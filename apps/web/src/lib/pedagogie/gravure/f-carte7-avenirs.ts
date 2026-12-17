/**
 * Card 7, « Un passé, vingt avenirs »: where the twenty futures go in the drawing. Every future starts on his entry and ends on
 * the level it touches ; what is between is a soft line through its own prices. Pure and deterministic.
 */
import type { Point } from '../lumiere';

/** A cubic piece: its two pulls, then the point it reaches. */
export type Piece = readonly [number, number, number, number, number, number];

/**
 * How far from the entry each step of a future stands. Near the entry it keeps the step of the candles ; further away time
 * closes up, as a road does toward the horizon, so the longest future ends exactly at `place` and the past keeps its width.
 * When everything fits, no step is closed up.
 */
export function horizon(pas: number, place: number, duree: number): (k: number) => number {
  if (pas * duree <= place) return (k) => k * pas;
  let bas = 1e-3;
  let haut = duree * 100;
  for (let i = 0; i < 60; i += 1) {
    const milieu = (bas + haut) / 2;
    if (pas * milieu * Math.log(1 + duree / milieu) < place) bas = milieu;
    else haut = milieu;
  }
  return (k) => pas * bas * Math.log(1 + k / bas);
}

/** The height of a broken line at a place, its points ordered from left to right. */
function hauteurA(points: readonly Point[], x: number): number {
  let i = 1;
  while (i < points.length - 1 && points[i]![0] < x) i += 1;
  const [xa, ya] = points[i - 1]!;
  const [xb, yb] = points[i]!;
  const part = Math.max(0, Math.min(1, (x - xa) / (xb - xa)));
  return ya + (yb - ya) * part;
}

/**
 * The same future with its trembling taken out: every `ecart` px, the mean of its prices around. Past an end, the line goes
 * on turned over around it, so the mean at that end is the end itself (it leaves his entry, it stops on its level) and it
 * arrives without an elbow. A mean never leaves the prices it is made of: no future touches a level it did not touch.
 */
export function adoucir(points: readonly Point[], ecart: number, rayon: number): Point[] {
  const premier = points[0];
  const dernier = points.at(-1);
  if (!premier || !dernier || points.length < 2) return [...points];
  const [x0, y0] = premier;
  const [x1, y1] = dernier;
  const ys = points.map(([, y]) => y);
  const haut = Math.min(...ys);
  const bas = Math.max(...ys);
  const lire = (x: number) =>
    x < x0
      ? 2 * y0 - hauteurA(points, Math.min(x1, 2 * x0 - x))
      : x > x1
        ? 2 * y1 - hauteurA(points, Math.max(x0, 2 * x1 - x))
        : hauteurA(points, x);
  const n = Math.max(2, Math.round((x1 - x0) / ecart));
  return Array.from({ length: n + 1 }, (_, i): Point => {
    if (i === 0) return premier;
    if (i === n) return dernier;
    const x = x0 + ((x1 - x0) * i) / n;
    let somme = 0;
    let poids = 0;
    for (let k = -8; k <= 8; k += 1) {
      const p = Math.exp(-((k / 4) ** 2) / 2);
      somme += p * lire(x + (k / 8) * rayon);
      poids += p;
    }
    return [x, Math.max(haut, Math.min(bas, somme / poids))];
  });
}

/** The ends of the futures of one level, kept in their order and far enough from each other to be counted. */
export function ecarter(fins: readonly number[], ecart: number, bord: number): number[] {
  const ordre = fins.map((x, i) => ({ x, i })).sort((a, b) => a.x - b.x);
  for (let k = 1; k < ordre.length; k += 1)
    ordre[k]!.x = Math.max(ordre[k]!.x, ordre[k - 1]!.x + ecart);
  let limite = bord;
  for (const o of ordre.reverse()) {
    o.x = Math.min(o.x, limite);
    limite = o.x - ecart;
  }
  const out = [...fins];
  for (const { x, i } of ordre) out[i] = x;
  return out;
}

/** A soft line through points ordered from left to right, that never goes past any of them: no future leaves its levels. */
export function souple(points: readonly Point[]): Piece[] {
  const n = points.length - 1;
  if (n < 1) return [];
  const h = (i: number) => points[i + 1]![0] - points[i]![0];
  const pente = (i: number) => (points[i + 1]![1] - points[i]![1]) / h(i);
  const m = points.map((_, i) => {
    if (i === 0) return pente(0);
    if (i === n) return pente(n - 1);
    const a = pente(i - 1);
    const b = pente(i);
    if (a * b <= 0) return 0;
    const w1 = 2 * h(i) + h(i - 1);
    const w2 = h(i) + 2 * h(i - 1);
    return (w1 + w2) / (w1 / a + w2 / b);
  });
  return Array.from({ length: n }, (_, i): Piece => {
    const [x0, y0] = points[i]!;
    const [x1, y1] = points[i + 1]!;
    const tiers = h(i) / 3;
    return [x0 + tiers, y0 + m[i]! * tiers, x1 - tiers, y1 - m[i + 1]! * tiers, x1, y1];
  });
}
