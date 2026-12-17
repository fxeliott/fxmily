import type { Point } from '../lumiere';
import type { Bougie } from './b-carte5-bougie';
import { serre } from './m4a-marche';

/**
 * The markets of the drawings of modules 4 and 5: candles written as prices, in a field of 100 by 100 stretched to its
 * box. A price goes up with its number ; a candle opens where the one before closed. Fictive prices only, no unit.
 */
export const TOUT = 100;
/** The height of a price in the field, from the top. */
export const yDe = (prix: number) => TOUT - prix;

/** A candle: where it closes, then how far its wick goes above its body, and below. */
export type Pas = readonly [ferme: number, dessus?: number, dessous?: number];

/** The candles of a market, one step of `pas` apart, the first one at `x0`. */
export function marche(x0: number, pas: number, depart: number, suite: readonly Pas[]): Bougie[] {
  let ouvre = depart;
  return suite.map(([ferme, dessus = 1, dessous = 1], i) => {
    const b = {
      x: x0 + i * pas,
      ouvre: yDe(ouvre),
      ferme: yDe(ferme),
      haut: yDe(Math.max(ouvre, ferme) + dessus),
      bas: yDe(Math.min(ouvre, ferme) - dessous),
    };
    ouvre = ferme;
    return b;
  });
}

/** Where the hand stands across the field, at this time: it leaves `marge` empty on each side. */
export const xDe = (t: number, marge: number) => marge + (TOUT - 2 * marge) * t;

/** How much of a candle is there when the hand stands at `x`: it forms over its own step. */
export const formee = (b: Bougie, pas: number, x: number) => serre((x - b.x) / pas + 0.5);

/** The height of the price under the hand, from the top ; the first open before it, the last close after. */
export function prixSous(bougies: readonly Bougie[], pas: number, x: number): number {
  let y = bougies[0]?.ouvre ?? 0;
  for (const b of bougies) {
    const p = formee(b, pas, x);
    if (p > 0) y = b.ouvre + (b.ferme - b.ouvre) * p;
  }
  return y;
}

/** Points written as prices, as points of the field. */
export const pointsDe = (points: readonly Point[]): Point[] =>
  points.map(([x, prix]) => [x, yDe(prix)] as const);

/** What comes in softly over `duree`, once the hand has passed `x`. */
export const venu = (x: number, depuis: number, duree = 10) => {
  const s = serre((x - depuis) / duree);
  return s * s * (3 - 2 * s);
};
