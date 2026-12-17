import { marche, yDe, type Pas } from './m25b-marche';
import { doux, serre } from './m4a-marche';

/**
 * One decided risk, two stops: what is at stake is how far the stop is times how big the position is. The risk is twelve
 * pearls, always the same ones, laid out between the entry and the stop: as many rows as the stop is far, as many side by
 * side as the size. Pull the stop away and they go down into the room it makes: there are fewer side by side. Prices in the
 * field of m25b-marche, fictive.
 */
export const RISQUE = 12;
export const ENTREE = 70;
/** The zone: the price turns in it, the entry is on the way back up, both stops are under it. */
export const ZONE = { haut: 79, bas: 61 } as const;
/** How deep a row is, in prices. */
export const RANG = 6.6;
/** Where each of the two stops hangs from the entry, after the market. */
export const COLONNES = { court: 44.5, large: 76.5 } as const;
/** The short stop, in rows ; the held one, from the first instant further than it, or its name would lie. */
export const COURT = 2;
export const LARGE = { de: 3, a: 6 } as const;

/** Where the held stop is at this share of the gesture, in rows, and the size the same risk leaves it. */
export function positionA(t: number): { rangs: number; taille: number } {
  const rangs = LARGE.de + (LARGE.a - LARGE.de) * serre(t);
  return { rangs, taille: RISQUE / rangs };
}
/** The height of a stop this many rows under the entry, from the top of the field. */
export const yStop = (rangs: number) => yDe(ENTREE - rangs * RANG);

/** A place of a layout: across, then down. */
type Place = readonly [colonne: number, rang: number];
/** The way the last column takes when there is room for one row more: down along its side, then in under the others. */
const sousTrois = (s: number): Place => (s <= 3 ? [3, s] : [6 - s, 3]);
/** The same with a fifth row, then a sixth one. */
const sousQuatre = (s: number, bas: number): Place => (s <= bas ? [2, s] : [2 + bas - s, bas]);
/** The twelve pearls of the held stop, this many rows away: four side by side, then three, then two ; none under the stop. */
export function perles(rangs: number): Place[] {
  const trois = 4 * doux((rangs - 3.3) / 0.7);
  const cinq = 3 * doux((rangs - 4.2) / 0.9);
  const six = 6 * doux((rangs - 4.8) / 1.2);
  const places: Place[] = [];
  for (let r = 0; r < 3; r++) places.push([0, r], [1, r]);
  // The third column: its two last pearls make the fifth row, its two first the sixth.
  const colonne = (r: number) => sousQuatre(r + (r > 1 ? cinq : six), r > 1 ? 4 : 5);
  for (let r = 0; r < 3; r++) places.push(colonne(r));
  for (let r = 0; r < 3; r++) places.push(r === 0 && cinq > 0 ? colonne(3) : sousTrois(r + trois));
  return places.map(([c, r]) => [c, Math.min(r, rangs - 1)] as const);
}
/** Those of the short stop. */
export const COURTES: Place[] = Array.from(
  { length: RISQUE },
  (_, k) => [k % (RISQUE / COURT), Math.floor(k / (RISQUE / COURT))] as const,
);
/** The height of the pearls of a row, from the top of the field: in the middle of what it takes. */
export const yPerle = (rang: number) => yStop(rang + 0.5);

/**
 * The price: it comes down into the zone, is refused there twice, the second time less low, and only then is the entry
 * posed, on the last close. What comes after is not told.
 */
export const PAS = 4.5;
export const DEMI = 1.45;
export const X0 = 2.5;
const CHEMIN: readonly Pas[] = [
  [93, 1, 1.5],
  [95, 1.5, 1],
  [87, 1, 1],
  [79, 1, 2],
  [66, 1, 3],
  [72.5, 1.5, 1],
  [71, 2, 1],
  [67.5, 1, 1.5],
  [ENTREE, 1, 1],
];
export const BOUGIES = marche(X0, PAS, 98, CHEMIN);
export const X_ENTREE = X0 + (BOUGIES.length - 1) * PAS;
