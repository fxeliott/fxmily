import { marche, prixSous, venu, yDe, type Pas } from './m25b-marche';
import { doux } from './m4a-marche';

/**
 * Module 5, the push carried over: a push down, a correction, then the size of the push hung again from where the next one
 * starts. What it gives is a wide zone, never one price ; the market stops before it, so the measure is never seen to work.
 * Fictive prices only.
 */
export const MARGE = 4;
export const PAS = 3.1;
export const DEMI = 1;
const HAUT_1 = 95;
const POUSSEE: readonly Pas[] = [
  [90, 2, 1],
  [82, 1, 1],
  [78, 1, 2],
  [69, 1, 1],
  [64, 1, 1],
  [56, 1, 1],
  [53, 2, 2],
];
/** A correction has a structure: it comes and goes. */
const CORRECTION: readonly Pas[] = [
  [56, 2, 3],
  [61, 2, 1],
  [59, 3, 1],
  [57, 1, 2],
  [62, 1, 1],
  [66, 2, 1],
  [64, 3, 2],
  [68, 2, 1],
];
/** The next push is another push: other bodies, another rhythm. */
const SUIVANTE: readonly Pas[] = [
  [64.5, 1, 1],
  [57, 1, 2],
  [58.5, 2, 2],
  [52, 2, 1],
  [54.5, 1, 1.5],
  [46.5, 2, 2],
];
export const BAS_1 = 53;
export const HAUT_2 = 68;
export const TAILLE = HAUT_1 - BAS_1;
export const X0 = MARGE + PAS / 2;
export const BOUGIES = marche(X0, PAS, HAUT_1, [...POUSSEE, ...CORRECTION, ...SUIVANTE]);
const fin = (nombre: number) => X0 + (nombre - 0.5) * PAS;
/** Where the hand stands when the push ends, when the next one starts, when the market is drawn. */
export const X_BAS = fin(POUSSEE.length);
export const X_SUIVANTE = fin(POUSSEE.length + CORRECTION.length);
export const X_FIN = fin(BOUGIES.length);
/** The measure: a thread hung from the start of the push, down to where the push ends. */
export const DEBUT = { x: X0 - PAS / 2, prix: HAUT_1 } as const;
/** The zone at the end of the measure: wide around the size of the push, under the start of the next one. Open below. */
const DEMI_ZONE = 11;
export const MILIEU = HAUT_2 - TAILLE;
export const ZONE_HAUT = MILIEU + DEMI_ZONE;
export const prix = (x: number) => prixSous(BOUGIES, PAS, x);

/**
 * The measure with the hand at `x`, in heights from the top: how far down the first thread is, then the thread carried: where
 * it is, its top, its end, and how much it is set (it is pale on its way).
 */
export function mesure(x: number) {
  const part = doux((x - X_BAS) / (X_SUIVANTE - X_BAS));
  const haut = yDe(HAUT_1 + (HAUT_2 - HAUT_1) * part);
  return {
    prise: prix(Math.min(x, X_BAS)),
    x: DEBUT.x + (X_SUIVANTE - DEBUT.x) * part,
    haut,
    bas: haut + TAILLE,
    posee: venu(x, X_SUIVANTE - 3, 6),
  };
}
