import type { Bougie, Champ } from './b-carte5-bougie';

/**
 * A price that comes down to a zone under it, in shares of its field (the price rises when `y` falls). The alert stands on a
 * price, the edge it meets first: the top of the zone. The last candle crosses it by its wick, and the story stops there:
 * nothing of what comes after is drawn.
 */
export const BORD = 64;
export const BAS = 86;
const SUITE: readonly (readonly [ouvre: number, ferme: number, haut: number, bas: number])[] = [
  [12, 20, 9, 23],
  [20, 15, 12, 22],
  [15, 27, 13, 30],
  [27, 34, 25, 38],
  [34, 28, 25, 36],
  [28, 42, 27, 45],
  [42, 37, 34, 44],
  [37, 48, 36, 51],
  [48, 55, 46, 58],
  [55, BORD, 53, BORD + 3],
];
const PAS = 100 / SUITE.length;
export const CHAMP: Champ = { largeur: 100, hauteur: 100, demi: 2.3 };
export const BOUGIES: readonly Bougie[] = SUITE.map(([ouvre, ferme, haut, bas], k) => ({
  x: PAS * (k + 0.5),
  ouvre,
  ferme,
  haut,
  bas,
}));

/** The price at this share of the time: in the candle being made, from its open to its close. */
export function prixA(t: number): number {
  const p = Math.max(0, Math.min(1, t)) * BOUGIES.length;
  const k = Math.min(Math.floor(p), BOUGIES.length - 1);
  const b = BOUGIES[k]!;
  return b.ouvre + (b.ferme - b.ouvre) * (p - k);
}
