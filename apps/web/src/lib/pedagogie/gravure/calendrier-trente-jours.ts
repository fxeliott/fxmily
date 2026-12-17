import { hauteurDe, type Point } from '@/lib/pedagogie/lumiere';

import { serre } from './m4a-marche';
import { souple } from './souple';

/**
 * Thirty days of a fictional account, for the four counters of the block: one thread, one pearl a day, at the height of its
 * result. The results are only ever shown as heights next to the two levels the block gives (the profitable day, the share of the
 * total) ; the days that stay on its level have no closed trade. After the last one, nothing is closed any more and the account
 * closes when the block's delay is over.
 */
export const JOURS = 30;
/** What the block says ; the component draws only when its lines say the same. */
export const REGLES = { joursTrades: 4, profitable: 1, constance: 40, inactivite: 20 } as const;

export interface Jour {
  jour: number;
  resultat: number;
}
export const JOURNEES: readonly Jour[] = [
  { jour: 1, resultat: -0.4 },
  { jour: 2, resultat: 0.5 },
  { jour: 3, resultat: 1.2 },
  { jour: 4, resultat: 1.5 },
  { jour: 5, resultat: 1.1 },
  { jour: 7, resultat: -0.6 },
  { jour: 8, resultat: -0.3 },
  { jour: 10, resultat: 1.3 },
];
export const DERNIER = 10;

/** The field of the thread: 1000 wide, a hundred for a result of one ; two of them over its level, one under it. */
export const LARGE = 1000;
export const HAUT = 300;
export const ZERO = 200;
export const DE = 30;
/** Where the evening of a day is: its pearl. The field starts a day before the first one. */
export const xDe = (jour: number): number => DE + ((LARGE - 2 * DE) * jour) / JOURS;

/** How much of a day is gone, at this share of the thirty days. */
export const partDuJour = (t: number, jour: number): number => serre(t * JOURS - jour + 1);

/** The thread at this share of the time: a day rises to its result as the hand comes to its evening. */
export const fil = (t: number): Point[] =>
  Array.from({ length: JOURS + 1 }, (_, jour): Point => {
    const resultat = JOURNEES.find((j) => j.jour === jour)?.resultat ?? 0;
    return [xDe(jour), ZERO - 100 * resultat * partDuJour(t, jour)];
  });

/** The result at the hand: it is on the thread, and on its pearl at the evening of a day. */
export function tenu(t: number): number {
  const part = serre(t) * JOURS;
  const k = Math.min(JOURS - 1, Math.floor(part));
  const voisins = fil(t).slice(Math.max(0, k - 1), k + 3);
  const de = voisins[0]![0];
  const a = voisins[voisins.length - 1]![0];
  return (ZERO - hauteurDe(souple(voisins), (xDe(part) - de) / (a - de))) / 100;
}

/** The days without a closed trade, one pearl each on the level of the thread ; the last one is the closing, drawn apart. */
export const calmes = (): string =>
  Array.from({ length: JOURS - 1 }, (_, k) => k + 1)
    .filter((jour) => !JOURNEES.some((j) => j.jour === jour))
    .map((jour) => `M${Number(xDe(jour).toFixed(3))} ${ZERO}h0.01`)
    .join('');

/** The whole gain so far, losses taken out. */
export const total = (t: number): number =>
  JOURNEES.reduce((somme, j) => somme + j.resultat * partDuJour(t, j.jour), 0);

/** What no day may go above: the share of the whole gain. */
export const plafond = (t: number): number => Math.max(0, total(t) * (REGLES.constance / 100));

export const estProfitable = (resultat: number): boolean => resultat >= REGLES.profitable;

/** How far each counter is met, from 0 to 1, eased over a day: traded days, a profitable day, consistency, inactivity. */
export function compteurs(t: number): [number, number, number, number] {
  const faits = JOURNEES.map((j) => ({ ...j, part: partDuJour(t, j.jour) }));
  const quatrieme = faits[REGLES.joursTrades - 1];
  const premier = faits.find((j) => estProfitable(j.resultat));
  const plusGrand = Math.max(0, ...faits.map((j) => j.resultat * j.part));
  const ecart = plafond(t) - plusGrand;
  const fait = faits.some((j) => j.part === 1);
  return [
    quatrieme?.part ?? 0,
    premier?.part ?? 0,
    fait ? serre(ecart / 0.04) : 0,
    serre((t * JOURS - DERNIER) / REGLES.inactivite),
  ];
}
