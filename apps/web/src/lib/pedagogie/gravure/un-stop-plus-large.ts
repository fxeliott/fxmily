import { marche, type Pas } from './m25b-marche';
import { serre } from './m4a-marche';

/**
 * Module 5, a wider stop. One sell, one market, one entry, one zone to leave in ; two stops, side by side. How far the
 * exit is never changes: what changes is how many times the risk fits on the way to it. Fictive prices only.
 */
export const ENTREE = 66;
/** The zone the price came back to: bounded by the closes of its turn (the last one up, the first one down). */
export const ZONE = { bas: 70, haut: 87 } as const;
/** The zone he leaves in: the times are counted up to the side the price would come to it from. */
export const SORTIE = { haut: 16, bas: 3 } as const;
export const DISTANCE = ENTREE - SORTIE.haut;
/** The two risks: above the last wicks, above the whole zone. Whole numbers of times in the distance, to be counted. */
export const FOIS_MECHES = 3;
export const FOIS_ZONE = 2;
export const RISQUE_MECHES = DISTANCE / FOIS_MECHES;
export const RISQUE_ZONE = DISTANCE / FOIS_ZONE;
/** Where each of the two measures stands, side by side after the market. */
export const COTES = { meches: 78, zone: 93 } as const;
export const PAS = 4.9;
export const DEMI = 1.5;
export const X0 = 3.5;
/** The turn that makes the zone, what left from it, then the way back to it: it is refused there, more than once. */
const DEPART: readonly Pas[] = [
  [ZONE.haut, 1.5, 2],
  [ZONE.bas, 1, 1],
  [58, 1, 1],
  [49, 2, 2],
  [45, 1, 3],
];
const RETOUR: readonly Pas[] = [
  [50, 1, 1],
  [61, 2, 1],
  [73, 1, 1.5],
  [76, 4, 2],
  [72.5, 3, 1.5],
  [75, 5.5, 1],
  [74, 4, 3],
  [70, 2, 1],
  [ENTREE, 1, 1.5],
];
export const BOUGIES = marche(X0, PAS, 79, [...DEPART, ...RETOUR]);
export const X_ENTREE = X0 + (BOUGIES.length - 1) * PAS;
/** The highest price of the way back, the one the first stop stands above. */
export const PLUS_HAUT = Math.max(...BOUGIES.slice(DEPART.length).map((b) => 100 - b.haut));

/** The risk of the stop that widens, with the drawing held at `t`. */
export const risque = (t: number) => RISQUE_MECHES + (RISQUE_ZONE - RISQUE_MECHES) * t;
/** Where the stop stands, then each place the risk brings the price to, under the entry. */
export const places = (r: number) => [
  ENTREE + r,
  ...Array.from({ length: FOIS_MECHES }, (_, k) => ENTREE - (k + 1) * r),
];
/** How far past that side it is gone: less than half a pearl. */
export const BORD = 1.4;
/** How much of the last time is still there: at the near side of the exit it no longer fits, and goes out on that side. */
export const reste = (r: number) => serre(1 - (FOIS_MECHES * r - DISTANCE) / BORD);
/** The stop is above the whole zone, softly: what its sentence waits for. */
export const audessus = (r: number) => serre((ENTREE + r - ZONE.haut) / 1.5);
