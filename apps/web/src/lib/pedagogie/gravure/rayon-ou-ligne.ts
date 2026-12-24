/**
 * The ray or the line (module 2, the card « rayon horizontal et favoris »): one small chart of candles, one level, two
 * tools. The level is the high of one candle, the point that justifies it. The horizontal LINE crosses the whole chart,
 * even the left, where older candles fall through it and the level means nothing ; the horizontal RAY starts at that
 * point and runs to the right, where the price comes back to it. A fictitious market, no pair named.
 */
export interface Bougie {
  readonly ouvre: number;
  readonly haut: number;
  readonly bas: number;
  readonly ferme: number;
}

const b = (ouvre: number, haut: number, bas: number, ferme: number): Bougie => ({
  ouvre,
  haut,
  bas,
  ferme,
});

export const BOUGIES: readonly Bougie[] = [
  // An older fall, which goes through the level: there it means nothing.
  b(113.0, 113.6, 112.2, 112.5),
  b(112.5, 112.9, 111.1, 111.4),
  b(111.4, 111.8, 109.6, 110.2),
  b(110.2, 110.9, 109.1, 109.5),
  b(109.5, 110.3, 108.4, 108.8),
  b(108.8, 109.2, 107.3, 107.6),
  b(107.6, 108.4, 106.9, 108.1),
  b(108.1, 108.3, 106.5, 106.8),
  // A rise to the high that makes the level.
  b(106.8, 108.0, 106.6, 107.8),
  b(107.8, 108.9, 107.4, 108.6),
  b(108.6, 109.0, 107.9, 108.2),
  b(108.2, 109.4, 108.0, 109.2),
  b(109.2, 109.8, 108.9, 109.5),
  b(109.5, 110.0, 108.7, 108.9),
  // A fall, then the price comes back to the level and turns under it.
  b(108.9, 109.1, 107.6, 107.9),
  b(107.9, 108.2, 106.8, 107.0),
  b(107.0, 107.4, 105.9, 106.3),
  b(106.3, 107.1, 105.8, 106.9),
  b(106.9, 107.0, 105.5, 105.9),
  b(105.9, 107.2, 105.7, 107.0),
  b(107.0, 108.3, 106.8, 108.1),
  b(108.1, 109.2, 107.9, 109.0),
  b(109.0, 109.9, 108.6, 109.3),
  b(109.3, 109.8, 108.2, 108.4),
  b(108.4, 108.7, 107.3, 107.5),
  b(107.5, 108.0, 106.9, 107.7),
];

/** The candle whose high makes the level, and the level. */
export const ORIGINE = 13;
export const NIVEAU = BOUGIES[ORIGINE]!.haut;

export type Vue = 'ligne' | 'rayon';
export const VUES: readonly Vue[] = ['ligne', 'rayon'];

export const sens = (x: Bougie): 'hausse' | 'baisse' => (x.ferme >= x.ouvre ? 'hausse' : 'baisse');

/** The candles the level goes through: their low under it, their high above it. */
export const traversees = (bougies: readonly Bougie[] = BOUGIES, niveau = NIVEAU): number[] =>
  bougies.flatMap((x, i) => (x.bas < niveau && niveau < x.haut ? [i] : []));

/** The drawing, in the units of its box: candles from edge to edge with a margin, prices from the lowest low to the highest high. */
export const LARGE = 400;
export const HAUT = 220;
const MARGE = 8;
const PAS = (LARGE - 2 * MARGE) / BOUGIES.length;
const BAS_PRIX = Math.min(...BOUGIES.map((x) => x.bas)) - 0.6;
const HAUT_PRIX = Math.max(...BOUGIES.map((x) => x.haut)) + 0.6;

const arrondi = (v: number) => Number(v.toFixed(3));

/** The middle of candle `i`, and the width of a body. */
export const xDe = (i: number): number => arrondi(MARGE + PAS * (i + 0.5));
export const CORPS = arrondi(PAS * 0.6);

/** Where a price sits: the highest high near the top, the lowest low near the bottom. */
export const yDe = (prix: number): number =>
  arrondi((HAUT * (HAUT_PRIX - prix)) / (HAUT_PRIX - BAS_PRIX));

/** A share of the box, in %, for what is laid over it. */
export const enPc = (v: number, sur: number): number => arrondi((100 * v) / sur);

/** Where the drawn level starts, in % of the width: the left edge for the line, its point for the ray. */
export const debutDe = (vue: Vue): number => (vue === 'ligne' ? 0 : enPc(xDe(ORIGINE), LARGE));
