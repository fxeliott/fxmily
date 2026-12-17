/**
 * The lost trade of card 1: its candles, what he had decided before (his entry, his stop), the market without him
 * afterwards, and the same loss told small, twice, in one soft curve. Pure and deterministic, in a box of 760 by 140 whose
 * lines go down: the price falls when `y` grows. The sheet stretches the box: a candle keeps its corners (`.fx-bougie`).
 */
import { aire, courbe, type Point } from '../lumiere';

import type { Bougie } from './b-carte5-bougie';

export const CHAMP = { largeur: 760, hauteur: 140, demi: 7.8 } as const;
const PAS = 25;
/** Where he came in, and the level he had set to leave at a loss. */
export const ENTREE = { x: 200, y: 62 } as const;
export const STOP = 118;
/** Where the price reaches the stop: the middle of the last candle of the trade. */
export const PERTE = 400;

/** Candles that follow one another: each opens where the one before closed. [close, above its body, under its body] */
function suite(
  rang: number,
  depart: number,
  fermetures: readonly (readonly [number, number, number])[],
): readonly Bougie[] {
  let ouvre = depart;
  return fermetures.map(([ferme, dessus, dessous], i) => {
    const b: Bougie = {
      x: PAS * (rang + i + 1),
      ouvre,
      ferme,
      haut: Math.min(ouvre, ferme) - dessus,
      bas: Math.max(ouvre, ferme) + dessous,
    };
    ouvre = ferme;
    return b;
  });
}

/** The market before he comes in, then his trade: it goes his way a moment, hesitates, falls, its wick takes the stop. */
export const TRADE: readonly Bougie[] = suite(0, 110, [
  [100, 5, 3],
  [104, 4, 5],
  [91, 6, 4],
  [83, 3, 6],
  [89, 5, 3],
  [74, 4, 5],
  [80, 7, 4],
  [ENTREE.y, 4, 3],
  [47, 6, 5],
  [33, 5, 4],
  [42, 8, 5],
  [27, 9, 4],
  [38, 6, 7],
  [59, 4, 6],
  [78, 7, 5],
  [108, 4, STOP - 108],
]);

/** The rank of the candle at whose close he comes in. */
export const RANG_ENTREE = 7;

/** The same market afterwards, without him: flat, over the level he left at and under it. It proves nobody right. */
export const APRES: readonly Bougie[] = suite(TRADE.length, 108, [
  [114, 4, 5],
  [106, 5, 4],
  [111, 4, 8],
  [119, 3, 4],
  [113, 6, 3],
  [121, 4, 3],
  [112, 5, 4],
  [107, 4, 6],
  [116, 3, 5],
  [110, 6, 4],
  [118, 4, 4],
  [114, 7, 3],
  [108, 4, 5],
  [115, 5, 4],
]);

/** The candles of his trade, from the one after his entry to the one that takes his stop. */
const VECUES = TRADE.slice(RANG_ENTREE + 1);
/**
 * When each of them is made, in shares of his trade (from his entry at 0 to his stop at 1): while the mark goes through its
 * width. The last one is half as long: the mark stops in its middle, where the stop is.
 */
export function momentDe(rang: number): { readonly de: number; readonly duree: number } {
  const n = VECUES.length;
  return { de: (rang + 0.5) / n, duree: (rang === n - 1 ? 0.5 : 1) / n };
}
/** The height of the price at this share of his trade ; the last candle takes the stop by its wick. */
export function prixDuTrade(part: number): number {
  const t = Math.max(0, Math.min(1, part));
  const rang = Math.min(VECUES.length - 1, Math.floor(t * VECUES.length - 0.5));
  const b = VECUES[rang];
  if (!b) return ENTREE.y;
  const { de, duree } = momentDe(rang);
  const vers = rang === VECUES.length - 1 ? STOP : b.ferme;
  return b.ouvre + (vers - b.ouvre) * Math.min(1, (t - de) / duree);
}

/** How far before his entry the story starts, in shares of the width of his trade: the first candle. */
export const AVANT = (PAS - ENTREE.x) / (PERTE - ENTREE.x);
/** The height of the price at this share of the way to his entry, from the close of the first candle. */
export function prixAvant(part: number): number {
  const t = Math.max(0, Math.min(1, part)) * RANG_ENTREE;
  const rang = Math.min(RANG_ENTREE - 1, Math.floor(t));
  const [a, b] = [TRADE[rang]!.ferme, TRADE[rang + 1]!.ferme];
  return a + (b - a) * (t - rang);
}

/** The same loss told small, in a box of 120 by 56: the same entry, the same stop, the same way down. */
export const PETITE = {
  largeur: 120,
  hauteur: 56,
  depart: 12,
  entree: 14,
  stop: 36,
  perte: 76,
} as const;
const CHUTE: readonly Point[] = [
  [PETITE.depart, PETITE.entree],
  [26, 12],
  [42, 17],
  [59, 27],
  [PETITE.perte, PETITE.stop],
];
/** Past the stop, when the plan is not kept: the loss goes on. */
const AU_DELA: readonly Point[] = [
  [PETITE.perte, PETITE.stop],
  [91, 44],
  [110, 49],
];

interface PetitePerte {
  /** The way down, and the ground it leaves over the stop, what he accepted to lose: the same in both. */
  readonly chute: string;
  readonly enjeu: string;
  /** What went past the stop and the ground it leaves under it: empty when the plan is kept. */
  readonly suite: string;
  readonly trop: string;
  /** Where the trade ends. */
  readonly bout: Point;
}
export function petitePerte(issue: 'suivi' | 'ecart'): PetitePerte {
  const chute = courbe(CHUTE);
  const enjeu = aire(CHUTE, PETITE.stop);
  if (issue === 'suivi') return { chute, enjeu, suite: '', trop: '', bout: CHUTE.at(-1)! };
  return {
    chute,
    enjeu,
    suite: courbe(AU_DELA),
    trop: aire(AU_DELA, PETITE.stop),
    bout: AU_DELA.at(-1)!,
  };
}
