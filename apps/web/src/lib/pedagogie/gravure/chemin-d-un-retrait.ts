import { courbe, hauteurDe, type Point } from '@/lib/pedagogie/lumiere';

import { doux, serre } from './m4a-marche';

/**
 * A withdrawal, in a field of 1000 by 340. The account is at one scale, the one of the card's own fictional firm: it
 * started at 100 with a floor at 89, is worth 104 the day it may ask, asks for 4, and goes on from 100. What it asks for
 * is ten threads that leave it one after the other as it comes down, between the height of the day and its own ; the door
 * draws them together, and none goes over the height of the day. The firm keeps one, nine are paid (90 %). After the door
 * their spacing is no scale ; their number is. No number of it is written on the drawing.
 */
export const LARGE = 1000;
export const HAUT = 340;
export const DE = 40;
export const A = 960;
export const CYCLE = 350;
/** Where the door is at its narrowest, where the firm takes its thread, and where that thread has gone out. */
export const PORTE = 560;
export const PART = 670;
export const GARDE = 800;
export const FONDS = { depart: 100, plancher: 89, jour: 104, min: 1, max: 5, part: 0.9 } as const;
export const DEMANDE = FONDS.jour - FONDS.depart;
export const BRINS = 10;
export const UNITE = 15;
/** How thick the sheaf is past the door: air between two threads, nearly three times what a thread is. */
const EPAIS = 38;
/** Where the threads start to be drawn together. */
const SERRE = 390;
export const y = (v: number): number => 300 - (v - FONDS.plancher) * UNITE;

/** The account: it waits for the day, gives what it asks for, and goes on, closer to the floor. */
export const COMPTE: readonly Point[] = (
  [
    [DE, 101.4],
    [98, 102.2],
    [156, 102],
    [222, 103],
    [288, 103.1],
    [CYCLE, 104],
    [386, 103],
    [428, 101.1],
    [476, 100.2],
    [548, 99.9],
    [640, 100.2],
    [742, 99.9],
    [850, 100.1],
    [A, 100],
  ] as const
).map(([x, v]): Point => [x, y(v)]);
export const TRAIT = courbe(COMPTE);
/** The height of the account at x. */
export const compteA = (x: number): number => hauteurDe(TRAIT, serre((x - DE) / (A - DE)));

/** The share of the sheaf each thread runs at: the first one is what the firm keeps. */
export const partDuBrin = (k: number): number => (k + 0.5) / BRINS;
/**
 * A share of the sheaf at x, from its bottom (0) to its top (1): it goes with the account, leaves it softly where the
 * account comes under it, then is drawn to its place past the door.
 */
export function hauteurDuFlot(x: number, part: number): number {
  const vers = doux(serre((x - SERRE) / (PORTE - SERRE)));
  const parti = y(FONDS.depart + DEMANDE * part);
  const place = y(FONDS.jour) + (1 - part) * EPAIS;
  const but = parti + (place - parti) * vers;
  const ecart = but - compteA(x);
  const tendre = 8 * doux(serre((x - CYCLE) / 60)) * (1 - 0.75 * vers);
  return but - (ecart + Math.sqrt(ecart * ecart + tendre * tendre)) / 2;
}
/** The middle of the threads the firm pays: the height of their name, at their end. */
export const MILIEU = partDuBrin(BRINS / 2);
const PAS = 40;
const ligne = (de: number, a: number, part: number): Point[] =>
  Array.from({ length: PAS + 1 }, (_, k) => de + ((a - de) * k) / PAS).map(
    (x): Point => [x, hauteurDuFlot(x, part)],
  );
/** The threads the firm pays: from the point of the day to the end of the field. */
export const VERSES: readonly string[] = Array.from({ length: BRINS - 1 }, (_, k) =>
  courbe(ligne(CYCLE, A, partDuBrin(k + 1))),
);
/** The thread it keeps: with the others up to the part, then it leaves them and goes out. */
export const GARDEE_AVANT = courbe(ligne(CYCLE, PART, partDuBrin(0)));
export const GARDEE = courbe(
  ligne(PART, GARDE, partDuBrin(0)).map(([x, v]): Point => {
    const s = (x - PART) / (GARDE - PART);
    return [x, v + 17 * s * s];
  }),
);

/** The door: two threads of the firm that close in on the sheaf, the largest request over it, the smallest under it. */
const APPROCHE = [
  [-205, 1],
  [-150, 0.7],
  [-95, 0.36],
  [-45, 0.11],
  [0, 0],
  [40, 0],
  [85, 0],
] as const;
export const ECART = 8;
export const PLAFOND: readonly Point[] = APPROCHE.map(
  ([dx, e]): Point => [PORTE + dx, hauteurDuFlot(PORTE, 1) - ECART - 26 * e],
);
export const MINIMUM: readonly Point[] = APPROCHE.slice(2).map(
  ([dx, e]): Point => [PORTE + dx, hauteurDuFlot(PORTE, 0) + ECART + 14 * e],
);
export const Y_PLANCHER = y(FONDS.plancher);
/** The height the account had the day of the cycle. */
export const Y_JOUR = y(FONDS.jour);
