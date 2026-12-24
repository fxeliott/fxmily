/**
 * A push, its correction, one more push, in a rising trend: the push goes up in one stroke ; the correction comes down by
 * jolts, for the buyers, the side of the trend, brake it at each small rebound, and it gives back less than the push took.
 * The price as a line, as he draws it by hand, not candles. Pure, in the units of a stretched field (y goes down as the
 * price rises).
 */
export type Point = readonly [number, number];

export const CHAMP = { largeur: 256, hauteur: 200 } as const;

/** Straight, nothing against it: every point on one line. */
export const POUSSEE: readonly Point[] = [
  [12, 184],
  [42, 124],
  [72, 64],
];
/** Down, a small rebound, down again: each rebound smaller than the fall before it, the last fall the shortest. */
export const CORRECTION: readonly Point[] = [
  [72, 64],
  [90, 94],
  [101, 78],
  [121, 108],
  [132, 93],
  [152, 122],
  [163, 108],
  [184, 128],
];
/** It leaves from the low of the correction, as straight as the first one, and goes past its top. */
export const RELANCE: readonly Point[] = [
  [184, 128],
  [213, 71],
  [241, 14],
];

/** The rebounds of a correction: each move up in it, from its foot to its top. */
export function rebonds(points: readonly Point[]): (readonly [Point, Point])[] {
  return points.slice(1).flatMap((b, i) => {
    const a = points[i]!;
    return b[1] < a[1] ? [[a, b] as const] : [];
  });
}
/** How many jolts a correction has: as many as its rebounds. */
export const aCoups = (points: readonly Point[]) => rebonds(points).length;
export const REBONDS = rebonds(CORRECTION);

const n = (v: number) => String(Math.round(v * 100) / 100);
const ligne = (points: readonly Point[]) =>
  points.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('');
/** The whole price, one stroke, the three phases end to end. */
export const TRACE = ligne([...POUSSEE, ...CORRECTION.slice(1), ...RELANCE.slice(1)]);
export const traitDe = (rebond: readonly [Point, Point]) => ligne(rebond);
/** Where the correction stands, in shares of the width: its own light, behind it. */
export const ZONE = {
  de: (CORRECTION[0]![0] / CHAMP.largeur) * 100,
  a: (CORRECTION[CORRECTION.length - 1]![0] / CHAMP.largeur) * 100,
} as const;
/** The glow at the foot of each rebond, in shares of the field: where the buyers hold the price. */
export const LUEURS = REBONDS.map(([[x, y]]) => ({
  x: (x / CHAMP.largeur) * 100,
  y: (y / CHAMP.hauteur) * 100,
}));
