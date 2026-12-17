import { courbe } from '../lumiere';
import { traitsEtires } from './m4a-marche';
import { marche, pointsDe, prixSous, type Pas } from './m25b-marche';

/**
 * Module 4, three W: the same W, three markets. Their legs fall and rise between the same prices, in as many candles ;
 * what differs is how the candles make it, and what came before. Fictive prices only.
 */
export const MARGE = 2;
/** Twenty-three candles, from one edge of the hand to the other. */
export const PAS = (100 - 2 * MARGE) / 23;
/** Half a body: it fills 72 % of its step. */
export const DEMI = PAS * 0.36;
export const X0 = MARGE + PAS / 2;
/** How many candles come before the W. */
export const AVANT = 5;
const DEPART = [83, 70, 30] as const;
const SUITES: readonly (readonly Pas[])[] = [
  // Before: a fall. It falls harder and harder, comes back by thin candles with wicks above ; at the end, sellers close.
  [
    [80, 1, 1],
    [77, 1, 1],
    [75, 1, 2],
    [72, 1, 1],
    [69, 1, 1],
    [64, 1, 1],
    [57, 1, 1],
    [47, 1, 1],
    [36, 1, 1],
    [24, 1, 2],
    [33, 7, 1],
    [34, 8, 5],
    [44, 7, 1],
    [54, 5, 1],
    [47, 2, 1],
    [39, 1, 1],
    [30, 1, 1],
    [22, 1, 2],
    [32, 5, 1],
    [39, 8, 1],
    [40, 8, 6],
    [46, 9, 1],
    [42, 13, 2],
  ],
  // Before: nothing decided. An even fall, an even return, a slower second fall.
  [
    [72, 3, 3],
    [68, 3, 4],
    [73, 3, 3],
    [69, 4, 3],
    [71, 4, 4],
    [62, 2, 2],
    [52, 1, 2],
    [44, 2, 2],
    [33, 2, 2],
    [24, 2, 4],
    [32, 2, 2],
    [40, 2, 2],
    [47, 2, 2],
    [54, 3, 2],
    [46, 2, 2],
    [37, 2, 3],
    [28, 2, 3],
    [24, 2, 5],
    [25, 5, 6],
    [33, 2, 2],
    [42, 2, 1],
    [47, 3, 2],
    [54, 4, 2],
  ],
  // Before: a push up that left from there. The falls lose their strength, the returns are full ; buyers close, up to the top of the W.
  [
    [29, 5, 5],
    [41, 1, 1],
    [55, 1, 1],
    [67, 1, 1],
    [71, 5, 1],
    [59, 1, 3],
    [47, 1, 4],
    [37, 1, 6],
    [30, 1, 8],
    [26, 1, 10],
    [35, 1, 1],
    [46, 1, 1],
    [53, 2, 1],
    [55, 4, 2],
    [44, 2, 4],
    [35, 1, 6],
    [29, 1, 9],
    [26, 1, 12],
    [31, 1, 2],
    [38, 0.8, 0.6],
    [45, 0.8, 0.6],
    [50, 0.8, 0.4],
    [55, 0.8, 0.4],
  ],
];
/** The three markets fill their field, from its floor to its top. */
const ECHELLE = 1.37;
const haut = (p: number) => 2 + (p - 14) * ECHELLE;
export const MARCHES = SUITES.map((s, k) =>
  marche(
    X0,
    PAS,
    haut(DEPART[k] ?? 0),
    s.map(([f, d = 1, b = 1]): Pas => [haut(f), d * ECHELLE, b * ECHELLE]),
  ),
);
export const prix = (k: number, x: number) => prixSous(MARCHES[k] ?? [], PAS, x);

/** What each market is drawn with, by direction. */
export const TRAITS = MARCHES.map((m) => traitsEtires(m, { demi: DEMI, rx: 0.6, ry: 1.5 }));

const x = (rang: number) => X0 + rang * PAS;
/** The one W, the same in the three fields: its name, not its candles. */
export const W = courbe(
  pointsDe(
    (
      [
        [4.5, 70],
        [6.4, 53],
        [8.2, 33],
        [9.5, 24.5],
        [10.9, 32],
        [12.6, 49],
        [13.8, 53],
        [15, 47],
        [16.4, 33],
        [17.6, 24.5],
        [19.2, 31],
        [20.8, 43],
        [22, 54],
      ] as const
    ).map(([rang, p]) => [x(rang), haut(p)] as const),
  ),
);
