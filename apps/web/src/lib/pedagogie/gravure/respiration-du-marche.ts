/**
 * The breath of the market: one push, its pull-back, one more push, and the air that goes with them on the same time. The
 * air is spent while a push lasts, it is gone where the push ends, it comes back while the price comes back. Pure.
 */
import { aire, courbe, type Point } from '../lumiere';
import { doux, marche } from './m4a-marche';

export const CHAMP = { largeur: 240, hauteur: 124, demi: 3.2 } as const;
/** The closes of each leg: a push loses its length where it has no air left ; the last one still has some. */
const JAMBES = [
  [104, 95, 98, 84, 72, 60, 52, 47, 45],
  [51, 58, 55, 64, 70, 73],
  [67, 58, 61, 48, 38, 28, 31, 21, 13],
] as const;
export const BOUGIES = marche(112, JAMBES, { pas: 10, meche: 5.5 });
/** Where the first push ends and where the second one starts, in shares of the time. */
export const FINS = [JAMBES[0].length / 24, (JAMBES[0].length + JAMBES[1].length) / 24] as const;

const VIDE = 0.02;
const REPRIS = 0.92;
/** How much air is left, from 0 to 1: the last push is drawn while it still has some, its end is not known. */
export function air(t: number): number {
  const [sommet, creux] = FINS;
  if (t <= sommet) return 1 - (1 - VIDE) * doux(t / sommet);
  if (t <= creux) return VIDE + (REPRIS - VIDE) * doux((t - sommet) / (creux - sommet));
  return REPRIS - REPRIS * doux(((t - creux) / (1 - creux)) * 0.6);
}

export const SOUFFLE = { largeur: 320, hauteur: 100 } as const;
const PAS = 32;
const BAS = 94;
const AMPLE = 86;
/** Where a stream of the breath stands at this moment: the whole air, or a share of it ; all of them meet when it is gone. */
export const hauteurDuSouffle = (t: number, part = 1) => BAS - AMPLE * part * air(t);
const points = (part: number): Point[] =>
  Array.from(
    { length: PAS + 1 },
    (_, i): Point => [(i / PAS) * SOUFFLE.largeur, hauteurDuSouffle(i / PAS, part)],
  );
/** The streams of the breath, from the widest to the thread, each one a share of the air. */
export const PARTS = [1, 0.78, 0.58, 0.4, 0.24, 0.1] as const;
export const COURANTS = PARTS.map((part) => courbe(points(part)));
export const CORPS = aire(points(1), SOUFFLE.hauteur);
