/**
 * The two lines that leave the loss of card 1, each in a box of 100 by 100 its sheet stretches: soft, always going down, both
 * ends upright (they join a column). Where the end of a line is while it is drawn, at one speed along what is seen. Pure and
 * deterministic.
 */
import type { Point } from '../lumiere';

export interface Ligne {
  readonly depart: Point;
  /** Each piece: its two pulls, then its end. */
  readonly morceaux: readonly (readonly [Point, Point, Point])[];
}

/** Accusing the outside: from the loss, to the left. */
export const ACCUSER: Ligne = {
  depart: [100, 0],
  morceaux: [
    [
      [100, 58],
      [0, 42],
      [0, 100],
    ],
  ],
};
/** Judging his decision: from the loss, to the right, where the second column stands beside the first. */
export const JUGER: Ligne = {
  depart: [0, 0],
  morceaux: [
    [
      [0, 58],
      [100, 42],
      [100, 100],
    ],
  ],
};
/** The same on a phone, where the second column stands under the first: one ribbon, around the words, back to the left. */
export const JUGER_ETROIT: Ligne = {
  depart: [65, 0],
  morceaux: [
    [
      [65, 12],
      [100, 10],
      [100, 29],
    ],
    [
      [100, 110],
      [0, 66],
      [0, 100],
    ],
  ],
};

/** The path of a line, in its box. */
export const traceDe = ({ depart, morceaux }: Ligne) =>
  `M${depart.join(' ')}${morceaux.map((m) => `C${m.map((p) => p.join(' ')).join(' ')}`).join('')}`;

const PAS = 32;
function lieux({ depart, morceaux }: Ligne): readonly Point[] {
  const points: Point[] = [depart];
  let de = depart;
  for (const [p, q, vers] of morceaux) {
    for (let k = 1; k <= PAS; k++) {
      const t = k / PAS;
      const u = 1 - t;
      const b = (i: 0 | 1) =>
        u * u * u * de[i] + 3 * u * u * t * p[i] + 3 * u * t * t * q[i] + t * t * t * vers[i];
      points.push([b(0), b(1)]);
    }
    de = vers;
  }
  return points;
}

/**
 * The end of a line of which this share is drawn, its box being this wide and this high on the page: where it is, in shares of
 * its box, and how long the line is down to it, in the units of the page.
 */
export function boutA(
  ligne: Ligne,
  part: number,
  largeur: number,
  hauteur: number,
): { readonly lieu: Point; readonly long: number } {
  const points = lieux(ligne);
  const longueurs = points.map(([x, y], i) => {
    const [xa, ya] = points[i - 1] ?? [x, y];
    return Math.hypot(((x - xa) / 100) * largeur, ((y - ya) / 100) * hauteur);
  });
  const long = Math.max(0, Math.min(1, part)) * longueurs.reduce((s, l) => s + l, 0);
  let reste = long;
  for (let i = 1; i < points.length; i++) {
    const l = longueurs[i]!;
    if (reste <= l && l > 0) {
      const [xa, ya] = points[i - 1]!;
      const [x, y] = points[i]!;
      return { lieu: [xa + ((x - xa) * reste) / l, ya + ((y - ya) * reste) / l], long };
    }
    reste -= l;
  }
  return { lieu: part > 0 ? points.at(-1)! : points[0]!, long };
}
