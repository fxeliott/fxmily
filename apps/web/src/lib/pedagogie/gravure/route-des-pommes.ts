import { courbe, type Point } from '../lumiere';
import { doux } from './m4a-marche';
import { marche, pointsDe, prixSous, yDe, type Pas } from './m25b-marche';

/**
 * Module 4, the apples at three euros: the road and the price are one line. The road leaves the seller, in zone A, and
 * reaches the bank, in zone B ; the next day it leaves the same seller again. The candles form on that line: the price
 * climbs from A to B, comes back down to A, where the seller is, and leaves for B again. The field ends before it arrives.
 * Heights in prices of the field, no unit.
 */
export const MARGE = 5;
export const ZONE_A = { bas: 12, haut: 24 } as const;
export const ZONE_B = { bas: 75, haut: 87 } as const;
export type Zone = { readonly bas: number; readonly haut: number };
export const DEMI = 0.92;
/** Where the seller and the bank stand, the same each day. */
export const MARCHAND = 18;
export const BANQUE = 81;
const MONTE: readonly Pas[] = [
  [23, 1, 2],
  [30, 1, 1],
  [28.2, 2, 1.5],
  [38, 1, 1],
  [46.5, 1.5, 1],
  [44.5, 1, 2],
  [53, 1, 1],
  [62, 1, 1],
  [59.8, 2, 1.5],
  [68.5, 1, 1],
  [76.5, 1, 1],
  [BANQUE, 2, 1],
];
const DESCEND: readonly Pas[] = [
  [78, 3, 1],
  [70, 1, 1],
  [73, 2, 1.5],
  [64, 1, 1],
  [55, 1, 1.5],
  [58, 1.5, 1],
  [49.5, 1, 1],
  [42, 1, 1],
  [44.2, 1.5, 2],
  [34.5, 1, 1],
  [26.5, 1, 1],
  [20.5, 1, 3],
];
const REVIENT: readonly Pas[] = [
  [24.5, 1, 1.5],
  [22.8, 2, 1.5],
  [31, 1, 1],
  [38.5, 1, 1],
  [36.4, 1.5, 1.5],
  [45, 1, 1],
  [53, 1.5, 1],
  [58, 1.5, 1],
];
const SUITE = [...MONTE, ...DESCEND, ...REVIENT];
export const PAS = (100 - 2 * MARGE) / SUITE.length;
export const BOUGIES = marche(MARGE + PAS / 2, PAS, MARCHAND, SUITE);
export const prix = (x: number) => prixSous(BOUGIES, PAS, x);

/** Where he leaves the seller, each of the two days, and how far from him the bank is. */
export const DEPARTS = [MARGE, MARGE + (MONTE.length + DESCEND.length) * PAS] as const;
export const LONGUEUR = MONTE.length * PAS;
const ROUTE: readonly Point[] = [
  [0, MARCHAND],
  [0.2, 27.5],
  [0.5, 50],
  [0.8, 71.5],
  [1, BANQUE],
];
/** The road, the same each day. */
export const routeDe = (depart: number) =>
  courbe(pointsDe(ROUTE.map(([s, p]): Point => [depart + s * LONGUEUR, p])));
/** How much of a zone is lit by the price under the hand: whole inside it, nothing at twenty from it. */
export function lumiere(zone: Zone, x: number): number {
  const p = yDe(prix(x));
  return doux(1 - Math.max(0, zone.bas - p, p - zone.haut) / 20);
}
