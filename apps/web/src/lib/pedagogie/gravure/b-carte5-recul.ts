/**
 * Card 5, one price told once: twenty-four candles, the entry, the pull-back that goes past « moins 1 % », then the resumption.
 * Both drawings of the card read this one list, so the market is the same on both sides by construction. Pure and
 * deterministic, in a field of 300 by 180 (y goes down): the same drawing on the server, in the browser and on paper.
 */
import { aire, courbe, type Point } from '../lumiere';

import type { Bougie } from './b-carte5-bougie';

export const CHAMP = { largeur: 300, hauteur: 180, demi: 4 } as const;
const PAS = 12.5;
const DEPART = 142;
const FERMETURES = [
  128, 133, 112, 93, 99, 70, 79, 75, 86, 80, 90, 84, 99, 114, 124, 119, 131, 121, 125, 106, 90, 92,
  72, 44,
] as const;
/** What each wick adds above and below its body. */
const MECHES_HAUT = [
  4, 5, 4, 5, 3, 4, 4, 6, 3, 4, 2, 5, 3, 3, 2, 5, 3, 4, 6, 4, 5, 6, 4, 5,
] as const;
const MECHES_BAS = [
  4, 5, 3, 2, 6, 3, 4, 5, 3, 6, 4, 5, 4, 2, 3, 4, 18, 19, 4, 5, 3, 4, 5, 3,
] as const;

export const BOUGIES: readonly Bougie[] = FERMETURES.map((ferme, i) => {
  const ouvre = i === 0 ? DEPART : FERMETURES[i - 1]!;
  return {
    x: PAS * i + PAS / 2,
    ouvre,
    ferme,
    haut: Math.min(ouvre, ferme) - MECHES_HAUT[i]!,
    bas: Math.max(ouvre, ferme) + MECHES_BAS[i]!,
  };
});

/** The rank of the candle at whose close he enters, the one that reaches « moins 1 % », the one of the low. */
export const RANGS = { entree: 5, coupe: 13, creux: 16 } as const;
const bout = (rang: number) => ({ x: PAS * (rang + 1), y: FERMETURES[rang]! });
export const ENTREE = bout(RANGS.entree);
export const COUPE = bout(RANGS.coupe);
export const CREUX = bout(RANGS.creux);
export const SORTIE = bout(BOUGIES.length - 1);
/** The share of the time at which this place is reached. */
export const instant = (p: { readonly x: number }) => p.x / CHAMP.largeur;
/** What the one who knows drew before: his zone, the level he leaves at if he is wrong, and the way he sees it going. */
export const ZONE = { gauche: 75, haut: 118, bas: 150 } as const;
export const LIMITE = 161;
/** One soft curve, bent to its end: the price keeps the idea, never the line, and ends lower than it. */
export const SCENARIO: readonly Point[] = [
  [ENTREE.x, ENTREE.y],
  [93, 81],
  [112, 93],
  [132, 103.5],
  [152, 111],
  [170, 116],
  [187, 121],
  [203, 125],
  [217, 117],
  [232, 98],
  [248, 69],
  [267, 43],
  [285, 28],
  [CHAMP.largeur, 20],
];
export const scenario = () => courbe(SCENARIO);

/** The height of the price at this place, along the candle being made. */
export function prixA(x: number): number {
  const i = Math.max(0, Math.min(BOUGIES.length - 1, Math.floor(x / PAS)));
  const b = BOUGIES[i]!;
  const part = Math.max(0, Math.min(1, x / PAS - i));
  return b.ouvre + (b.ferme - b.ouvre) * part;
}

/**
 * The moment of the hand: the share of the time whose candles are made, and the one being made, growing from its open.
 * At the end there is none.
 */
export function enCours(t: number): {
  readonly faits: number;
  readonly rang: number;
  readonly bougie: Bougie | null;
} {
  const place = Math.max(0, Math.min(1, t)) * BOUGIES.length;
  const rang = Math.floor(place);
  const b = BOUGIES[rang];
  if (!b) return { faits: 1, rang, bougie: null };
  const vers = (y: number) => b.ouvre + (y - b.ouvre) * (place - rang);
  return {
    faits: rang / BOUGIES.length,
    rang,
    bougie: { x: b.x, ouvre: b.ouvre, ferme: vers(b.ferme), haut: vers(b.haut), bas: vers(b.bas) },
  };
}

/** The closes from his entry to this candle, softened between its two ends: a surface is smooth, its ends are exact. */
export function cheminJusqua(rangFin: number): readonly Point[] {
  const bruts = Array.from({ length: rangFin - RANGS.entree + 1 }, (_, i) =>
    bout(RANGS.entree + i),
  );
  return bruts.map((p, i): Point => {
    const [a, b] = [bruts[i - 1], bruts[i + 1]];
    return a && b ? [p.x, (a.y + 2 * p.y + b.y) / 4] : [p.x, p.y];
  });
}

/** The ground between his entry and the price, up to this candle. */
export const ecart = (rangFin: number) => aire(cheminJusqua(rangFin), ENTREE.y);

/**
 * How hot his belly is when the price is at this place, from 0 at his entry to 1 at the cut: the worst he has been
 * through, so it never cools down while he is in.
 */
export function chaleurA(x: number): number {
  let pire: number = ENTREE.y;
  for (const b of BOUGIES.slice(RANGS.entree + 1, RANGS.coupe + 1)) {
    if (b.x - PAS / 2 >= x) break;
    pire = Math.max(pire, b.ouvre, prixA(Math.min(x, b.x + PAS / 2)));
    if (b.x + PAS / 2 <= x) pire = Math.max(pire, b.ferme);
  }
  return Math.min(1, (pire - ENTREE.y) / (COUPE.y - ENTREE.y));
}
