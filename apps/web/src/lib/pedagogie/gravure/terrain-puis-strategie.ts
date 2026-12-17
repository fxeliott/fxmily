import { courbe, type Point } from '../lumiere';
import { marche, prixSous, type Pas } from './m25b-marche';

/**
 * Module 5, first understand. A market that falls, slows down and turns ; then, on the candles already read, the
 * confirmations ; then two ends of equal worth, a position or none. After the candle that engages the price holds still:
 * it pays no one. Fictive prices only.
 */
export const MARGE = 3;
export const PAS = 3.25;
export const DEMI = 1.06;
export const X0 = 5;
const SUITE: readonly Pas[] = [
  [87, 2, 1],
  [79, 1, 1],
  [82.2, 2, 2],
  [72, 1, 1],
  [63, 1, 1],
  [65.6, 2, 1],
  [56, 1, 1],
  [48.5, 1, 2],
  [43, 2, 2],
  [39.6, 2, 3],
  [37.4, 2, 5],
  [39, 4, 9],
  [43.5, 3, 6],
  [52, 1, 1],
  [60, 1, 1],
  [57.2, 3, 2],
  [59, 2, 1],
  [55.4, 2, 2],
  [53.4, 2, 3],
  [55, 2, 6],
  [66, 1, 1],
  [62.6, 1.5, 1.5],
  [65.4, 1.5, 1],
  [61.6, 1, 2],
  [64, 1.5, 1.5],
  [60.8, 1, 1.5],
  [63.6, 1.5, 1],
];
/** The candles that confirm: the wick of the bottom, the end of the pullback, the candle that engages. */
export const CONFIRMENT = { meche: 11, recul: 19, engagement: 20 } as const;
export const BOUGIES = marche(X0, PAS, 94, SUITE);
export const X_FIN = X0 + (SUITE.length - 0.5) * PAS;
export const prix = (x: number) => prixSous(BOUGIES, PAS, x);
/** The same market before it is read: a thread of ink that goes where it goes, without a candle. */
export const FLOU = courbe([
  [X0 - PAS / 2, 6] as const,
  ...BOUGIES.filter((_, i) => i % 4 === 2).map((b): Point => [b.x, b.ferme]),
  [X_FIN, prix(X_FIN)] as const,
]);
/** Each confirmation stands on its candle: on the end of a wick, or on a close. Places in the field, from the top. */
export const CONFIRMATIONS: readonly Point[] = [
  [BOUGIES[CONFIRMENT.meche]!.x, BOUGIES[CONFIRMENT.meche]!.bas],
  [BOUGIES[CONFIRMENT.recul]!.x, BOUGIES[CONFIRMENT.recul]!.bas],
  [BOUGIES[CONFIRMENT.engagement]!.x, BOUGIES[CONFIRMENT.engagement]!.ferme],
];
/** A confirmation comes once the hand has read its candle. */
export const luA = (x: number) => x + 1.2 * PAS;
/** The two ends, one under the other where the field is empty, far from the last price: heights from the top. */
export const BOUTS = [75, 92] as const;
/** When they come: once the price has held still. */
export const X_BOUTS = 80;
