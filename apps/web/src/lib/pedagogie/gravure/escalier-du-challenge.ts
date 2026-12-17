import { hauteurDe, type Point } from '@/lib/pedagogie/lumiere';

import { doux, enPart, serre } from './m4a-marche';
import { souple } from './souple';

/**
 * The stairs of a challenge, in a field of 1000 by 372. A step is a lane: its limit under it, its target over it. One
 * account goes through it, from the middle. Target reached, the lane goes out and the next one is a new account, which starts
 * again in the middle of its own lane, lower than the target that was reached: nothing adds up from one step to the next.
 * The last test stays open, as far from one thread as from the other. Over it, the reward account: a limit, no target ; with
 * no test, it is the only step, and its line is open too.
 */
export const LARGE = 1000;
export const HAUT = 372;
export const DE = 45;
export const A = 955;
/** What the models ask for: none, one, two or three. */
export const EPREUVES = [0, 1, 2, 3] as const;

/** The limit of the reward account: at the top, over the last test ; alone, it has the field. */
const SOMMET = [300, 78, 78, 78] as const;
/** The target of the last test, under it. */
const HAUTE = 128;
/** From one lane to the next. */
const MONTEE = [0, 0, 56, 42] as const;
/** The target above the start, and the limit under it, which lies a little further. Always above a lane's climb. */
const GAIN = [118, 98, 76, 61] as const;
const RECUL = [124, 102, 78, 63] as const;
/** The air between two accounts, in shares of a step: one line has ended, the other has not begun. */
const AVANT = 0.1;
const APRES = 0.06;
/** How wide the reward account is, in widths of a test: it begins a step further than the last one. */
const PALIER = [1, 0.46, 0.7, 0.9] as const;
/** Never, for a light that is told when to go on and off. */
export const JAMAIS = 2;

export interface Marche {
  /** Where its threads begin and end. */
  de: number;
  a: number;
  /** Where its line begins and ends. */
  debut: number;
  fin: number;
  depart: number;
  limite: number;
  /** null on the reward account. */
  objectif: number | null;
  /** The shares of the time when its lane lights up, and goes out. */
  nait: number;
  passe: number;
}

const borne = (epreuves: number) => Math.max(0, Math.min(3, Math.trunc(epreuves)));
/** The share of the time when the hand is there. */
export const partDuTemps = (x: number) => (x - DE) / (A - DE);

export function marches(epreuves: number): Marche[] {
  const n = borne(epreuves);
  const depart = HAUTE + GAIN[n]!;
  const w = (A - DE) / Math.max(1, n);
  const tests = Array.from({ length: n }, (_, k): Marche => {
    const de = DE + k * w;
    const y = depart + (n - 1 - k) * MONTEE[n]!;
    const debut = k > 0 ? de + AVANT * w : de;
    const dernier = k === n - 1;
    const fin = dernier ? A : de + w - APRES * w;
    return {
      de: debut - DE / 2,
      a: dernier ? LARGE : fin + DE / 3,
      debut,
      fin,
      depart: y,
      limite: y + RECUL[n]!,
      objectif: y - GAIN[n]!,
      nait: partDuTemps(debut),
      passe: dernier ? JAMAIS : partDuTemps(fin),
    };
  });
  const limite = SOMMET[n]!;
  const de = n === 0 ? DE / 2 : A - w * PALIER[n]! - DE / 2;
  const sommet: Marche = {
    de,
    a: LARGE,
    debut: n === 0 ? DE : de,
    fin: A,
    depart: limite - RECUL[n]!,
    limite,
    objectif: null,
    nait: n === 0 ? 0 : JAMAIS,
    passe: JAMAIS,
  };
  return [...tests, sommet];
}

/** The way to a target, in shares: of the width of the line, of its gain or its loss (1 = the target, -1 = the limit). Each
    point is a top, a bottom or an end. */
const PASSE: readonly (readonly Point[])[] = [
  [
    [0, 0],
    [0.14, 0.16],
    [0.56, -0.82],
    [1, 1],
  ],
  [
    [0, 0],
    [0.2, 0.16],
    [0.64, -0.56],
    [1, 1],
  ],
];
/** The last test: near its limit, near its target (less in a narrow lane, where its name is), and open. */
const SOMMETS = [0, 0.74, 0.74, 0.38] as const;
const ouverte = (n: number): Point[] => [
  [0, 0],
  [0.3, -0.7],
  [0.72, SOMMETS[n]!],
  [1, 0.02],
];
/** The reward account alone: up, down, promised nothing. */
const SUITE: readonly Point[] = [
  [0, 0],
  [0.22, 0.3],
  [0.56, -0.66],
  [0.84, 0.12],
  [1, -0.1],
];

const pose = (m: Marche, gain: number, chemin: readonly Point[]): Point[] =>
  chemin.map(
    ([u, v]): Point => [
      m.debut + (m.fin - m.debut) * u,
      m.depart - (v > 0 ? gain : m.limite - m.depart) * v,
    ],
  );

/** One line a step he goes through: each test to its target but the last, which stays open ; the reward account only alone. */
export function passes(epreuves: number): Point[][] {
  const n = borne(epreuves);
  const ms = marches(n);
  if (n === 0) return [pose(ms[0]!, GAIN[0], SUITE)];
  return ms
    .slice(0, n)
    .map((m, k) => pose(m, GAIN[n]!, k === n - 1 ? ouverte(n) : PASSE[k % PASSE.length]!));
}

/** From a target to the start of the next account. */
export function passages(epreuves: number): Point[][] {
  const lignes = passes(epreuves);
  return lignes.slice(1).map((ligne, k) => [lignes[k]![lignes[k]!.length - 1]!, ligne[0]!]);
}

/** The height of the hand: on a line, or on its way from a target to the start of the next account. */
export function hauteur(epreuves: number, t: number): number {
  const x = DE + (A - DE) * serre(t);
  const lignes = passes(epreuves);
  for (const [k, ligne] of lignes.entries()) {
    const [x0, y0] = ligne[0]!;
    const [x1] = ligne[ligne.length - 1]!;
    if (x < x0) {
      const avant = lignes[k - 1]!;
      const [xa, ya] = avant[avant.length - 1]!;
      return ya + (y0 - ya) * doux(serre((x - xa) / (x0 - xa)));
    }
    if (x <= x1) return hauteurDe(souple(ligne), (x - x0) / (x1 - x0));
  }
  const derniere = lignes[lignes.length - 1]!;
  return derniere[derniere.length - 1]![1];
}

/** The limit under this share of the time: the beam of the hand stops on it. */
export function sol(epreuves: number, t: number): number {
  const ms = marches(epreuves).filter((m) => m.nait < JAMAIS);
  const x = DE + (A - DE) * serre(t);
  return ms.slice(1).reduce((y, m, k) => {
    const fin = ms[k]!.fin;
    return y + (m.limite - y) * doux(serre((x - fin) / (m.debut - fin)));
  }, ms[0]!.limite);
}

/** Where the light of the accounts may be: born and gone softly under each of them, dark between two. */
export function masque(epreuves: number): string {
  const arrets = marches(epreuves)
    .filter((m) => m.nait < JAMAIS)
    .flatMap((m) => {
      const tiers = (m.fin - m.debut) * 0.3;
      return [
        `transparent ${enPart(m.debut, LARGE)}`,
        `var(--fx-t1) ${enPart(m.debut + tiers, LARGE)}`,
        `var(--fx-t1) ${enPart(m.fin - tiers, LARGE)}`,
        `transparent ${enPart(m.fin, LARGE)}`,
      ];
    });
  return `linear-gradient(90deg, ${arrets.join(', ')})`;
}
