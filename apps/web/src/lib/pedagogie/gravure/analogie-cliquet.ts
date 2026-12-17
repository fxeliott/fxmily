import { hauteurDe, type Point } from '@/lib/pedagogie/lumiere';

import { souple } from './souple';

/**
 * A floor that follows, in a field of 1000 by 320: an account that makes two new highs, then comes down ; its highest so
 * far ; the floor, one margin under that highest. No number of a firm is here: the floor is never set by hand, it is read
 * from the account. The account ends where it started, well under its highest: no gain is promised, and for the same account
 * most of the margin is gone.
 */
export const LARGE = 1000;
export const HAUT = 320;
export const DE = 40;
export const A = 960;
/** From the highest to the floor: always the same. */
export const MARGE = 150;
const DEPART = 144;
const PIC = 36;
const X_PIC = 410;

/** The account: each of its turns. It loses its height in two legs, with a breath between them. */
const COMPTE: readonly Point[] = [
  [DE, DEPART],
  [175, 86],
  [240, 108],
  [X_PIC, PIC],
  [520, 90],
  [590, 81],
  [712, 128],
  [776, 120],
  [A, DEPART],
];
/** The share of the time at which the account is at the highest it will be. */
export const SOMMET = (X_PIC - DE) / (A - DE);

export const TRACE = souple(COMPTE);

const PAS = 368;
const VUS = Array.from({ length: PAS + 1 }, (_, i) => hauteurDe(TRACE, i / PAS));
const ATTEINTS = VUS.reduce<number[]>((l, y) => [...l, Math.min(y, l[l.length - 1] ?? y)], []);
/** It takes up softly, over a hundredth of the width: never a broken line, and never a way back. */
const DOUX = 4;
const PLUS_HAUTS = ATTEINTS.map((_, i) => {
  let somme = 0;
  for (let k = -DOUX; k <= DOUX; k++)
    somme += ATTEINTS[Math.max(0, Math.min(PAS, i + k))]! * (DOUX + 1 - Math.abs(k));
  return somme / (DOUX + 1) ** 2;
});
const lire = (l: readonly number[], t: number) => {
  const i = Math.max(0, Math.min(1, t)) * PAS;
  const k = Math.min(PAS - 1, Math.floor(i));
  return l[k]! + (l[k + 1]! - l[k]!) * (i - k);
};

/** Where the account is at this share of the time ; its highest so far ; the floor. */
export const compteA = (t: number): number => lire(VUS, t);
export const plusHautA = (t: number): number => lire(PLUS_HAUTS, t);
export const plancherA = (t: number): number => plusHautA(t) + MARGE;

const n = (v: number) => Number(v.toFixed(2)).toString();
const x = (i: number) => DE + ((A - DE) * i) / PAS;
/** A line through what was read, each flat stretch in one piece. */
const ligne = (l: readonly number[]) => {
  const dits = l.map((y, i) => [n(x(i)), n(y)] as const);
  return dits
    .filter(([, y], i) => i === 0 || i === PAS || y !== dits[i - 1]![1] || y !== dits[i + 1]![1])
    .map(([px, y]) => `${px} ${y}`);
};
const SOLS = ligne(PLUS_HAUTS.map((y) => y + MARGE));
export const PLUS_HAUT = `M${ligne(PLUS_HAUTS).join('L')}`;
export const PLANCHER = `M${SOLS.join('L')}`;
/** What is left under the account, down to the floor. */
export const RESTE = `${TRACE}L${[...SOLS].reverse().join('L')}Z`;
