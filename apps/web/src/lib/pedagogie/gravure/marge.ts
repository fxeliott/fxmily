import { tel } from './ton-risque';

/**
 * The margin of a challenge, drawn as light between the account and the level it must not reach (module 3). Two cards share
 * this field. « La perte du jour »: one day of the card's fictional firm, from a reset to the next ; the balance moves only
 * at a close, in steps, the equity lives, the level of the day is 5 % under the base ; at the reset the base of the next day
 * takes the higher of the two, and the margin starts again from 5 % of it. « Le plancher qui suit »: the four evenings of
 * the exercise and three floors (fixed, following the evenings, following the equity), a ratchet that never comes down.
 * Every number the sentences of a block say is computed here from the drawn lines: a block whose numbers differ is not drawn.
 */

/** A point of a line: x in % of the width, v a value of the account. */
export type Point = readonly [x: number, v: number];

/** The share of the width left empty on each side ; the hand of the ruler uses it too. */
export const DE = 5;
export const A = 95;
/** Where the highest and the lowest value of a field sit, in % of the height. */
const HAUT = 10;
const BAS = 90;

/** The values at the top and at the bottom of a field. */
export interface Champ {
  haut: number;
  bas: number;
}

export const placeY = (champ: Champ, v: number): number =>
  Number((HAUT + ((BAS - HAUT) * (champ.haut - v)) / (champ.haut - champ.bas)).toFixed(3));

/** The value of a line at x, straight between its points ; at a step (two points at one x) the later one. */
export function valeurA(trait: readonly Point[], x: number): number {
  for (let i = 0; i < trait.length; i += 1) {
    const [xi, vi] = trait[i]!;
    if (xi <= x) continue;
    if (i === 0) return vi;
    const [xp, vp] = trait[i - 1]!;
    return vp + ((vi - vp) * (x - xp)) / (xi - xp);
  }
  return trait[trait.length - 1]![1];
}

/** A line up to x: what the hand has already passed. */
export function couper(trait: readonly Point[], x: number): Point[] {
  const passe = trait.filter(([xi]) => xi <= x);
  const dernier = passe[passe.length - 1];
  if (passe.length === trait.length || (dernier && dernier[0] === x)) return passe;
  return [...passe, [x, valeurA(trait, x)]];
}

const fixe = (v: number) => Number(v.toFixed(3));

/** A line as a path of a 100 by 100 box. */
export const chemin = (champ: Champ, trait: readonly Point[]): string =>
  trait.map(([x, v], i) => `${i ? 'L' : 'M'}${fixe(x)} ${placeY(champ, v)}`).join('');

/** The light between two lines (the upper one first), as a closed path. */
export function bande(champ: Champ, dessus: readonly Point[], dessous: readonly Point[]): string {
  if (dessus.length < 2 || dessous.length < 2) return '';
  return `${chemin(champ, dessus)}L${chemin(champ, [...dessous].reverse()).slice(1)}Z`;
}

/** A number with one digit at most, as a French reader reads it: 1,5 ; 5 ; 93,1. */
export const unChiffre = (v: number): string => tel(Math.round(v * 10) / 10);

/** The numbers a sentence says, in order: 96,5 is one number. */
export const nombresDe = (ligne: string): number[] =>
  [...ligne.matchAll(/\d+(?:,\d+)?/gu)].map((m) => Number(m[0].replace(',', '.')));

/** Each line says exactly the numbers expected of it, in this order. */
export function disent(
  lignes: readonly string[],
  attendus: readonly (readonly number[])[],
): boolean {
  if (lignes.length !== attendus.length) return false;
  return attendus.every((nombres, i) => {
    const dits = nombresDe(lignes[i]!);
    return dits.length === nombres.length && dits.every((d, j) => Math.abs(d - nombres[j]!) < 1e-9);
  });
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* La perte du jour: one day, from a reset to the next.                                                               */
/* ------------------------------------------------------------------------------------------------------------------ */

/** The fictional firm of the card: base 100, a limit of 5 % of the base. */
export const BASE = 100;
export const PART = 5;
/** Noon: a loss of 2 is closed. The moment: a trade still open loses 1,5. The afternoon: it is closed at a loss of 1. */
export const MIDI = 30;
export const MOMENT = 44;
export const APRES = 60;
/** The reset: the base of the next day is taken here. */
export const BASCULE = 80;

/** The balance: it moves only at a close. */
export const SOLDE: readonly Point[] = [
  [DE, 100],
  [MIDI, 100],
  [MIDI, 98],
  [APRES, 98],
  [APRES, 97],
  [A, 97],
];

/** The equity: the balance plus what the open trades do. Equal to the balance whenever no trade is open. */
export const EQUITE: readonly Point[] = [
  [DE, 100],
  [10, 100],
  [15, 99.4],
  [19, 99.7],
  [24, 98.7],
  [27, 98.9],
  [MIDI, 98],
  [34, 98],
  [38, 97.3],
  [41, 97.1],
  [MOMENT, 96.5],
  [48, 96.8],
  [52, 97.6],
  [56, 97.2],
  [APRES, 97],
  [64, 97],
  [68, 97.5],
  [72, 97.3],
  [76, 98.4],
  [BASCULE, 98],
  [A, 98],
];

export const limiteDe = (base: number): number => (base * PART) / 100;
/** The base of the next day: the higher of the balance and the equity at the reset. */
export const BASE_DEMAIN = Math.max(valeurA(SOLDE, BASCULE), valeurA(EQUITE, BASCULE));

/** The level of the day: the base minus the limit ; at the reset, the one of the next day. */
export const NIVEAU: readonly Point[] = [
  [DE, BASE - limiteDe(BASE)],
  [BASCULE, BASE - limiteDe(BASE)],
  [BASCULE, BASE_DEMAIN - limiteDe(BASE_DEMAIN)],
  [A, BASE_DEMAIN - limiteDe(BASE_DEMAIN)],
];

export const CHAMP_JOUR: Champ = { haut: 100.8, bas: 92.4 };

/** The margin at x: the equity minus the level. */
export const margeA = (x: number): number => valeurA(EQUITE, x) - valeurA(NIVEAU, x);

/** What the balance alone would make him believe at x. */
export const margeDuSolde = (x: number): number => valeurA(SOLDE, x) - valeurA(NIVEAU, x);

/** The numbers the five sentences of the block must say, in order, all read on the drawn lines. */
export function nombresDuJour(): number[][] {
  const v = (trait: readonly Point[], x: number) => valeurA(trait, x);
  const soldeMidi = v(SOLDE, MIDI);
  const equiteMoment = v(EQUITE, MOMENT);
  const soldeSoir = v(SOLDE, BASCULE);
  const equiteSoir = v(EQUITE, BASCULE);
  const niveau = v(NIVEAU, DE);
  const niveauDemain = v(NIVEAU, BASCULE);
  return [
    [BASE, BASE, limiteDe(BASE), niveau, margeA(DE)],
    [BASE - soldeMidi, soldeMidi],
    [soldeMidi - equiteMoment, equiteMoment, margeA(MOMENT), margeDuSolde(MOMENT)],
    // Just before the reset the level is still the one of the day.
    [soldeMidi - soldeSoir, soldeSoir, equiteSoir - soldeSoir, equiteSoir, equiteSoir - niveau],
    [
      BASE_DEMAIN,
      Math.min(soldeSoir, equiteSoir),
      limiteDe(BASE_DEMAIN),
      niveauDemain,
      margeA(BASCULE),
    ],
  ];
}

/** Where the hand is, in % of the width, at this share of the ruler. */
export const xA = (t: number): number => DE + (A - DE) * Math.max(0, Math.min(1, t));

/* ------------------------------------------------------------------------------------------------------------------ */
/* Le plancher qui suit: four evenings, three floors.                                                                 */
/* ------------------------------------------------------------------------------------------------------------------ */

/** The evenings of days 1 to 4, in % of the width ; after the fourth, its night. */
export const SOIRS_X: readonly number[] = [25, 45, 65, 85];
/** The maximum loss of the exercise. */
export const PERTE_MAX = 6;

/**
 * The account of the exercise: its evenings are 100, 103, 101, 104 ; on day 4 its equity touches 106 before it closes.
 * Between two evenings it never passes the highest evening before, except on day 4: the floor that follows the equity is
 * then the one that follows the evenings, except on day 4, as the card says.
 */
export const COMPTE: readonly Point[] = [
  [DE, 100],
  [12, 99.2],
  [18, 99.6],
  [25, 100],
  [31, 101.2],
  [38, 102.1],
  [45, 103],
  [52, 102.2],
  [58, 101.6],
  [65, 101],
  [70, 102.4],
  [74, 104.6],
  [78, 106],
  [81.5, 105],
  [85, 104],
  [A, 104],
];

export type Vue = 'fixe' | 'soirs' | 'equite';
export const VUES: readonly Vue[] = ['fixe', 'soirs', 'equite'];

/**
 * A floor that follows the highest of a line in real time, never down: a ratchet. Where the line passes its highest, the
 * crossing is found, so that the floor starts rising exactly there.
 */
export function cliquet(trait: readonly Point[], perte: number): Point[] {
  let haut = trait[0]![1];
  const pts: Point[] = [[trait[0]![0], haut - perte]];
  for (let i = 1; i < trait.length; i += 1) {
    const [xp, vp] = trait[i - 1]!;
    const [x, v] = trait[i]!;
    if (v > haut) {
      if (vp < haut) pts.push([xp + ((x - xp) * (haut - vp)) / (v - vp), haut - perte]);
      haut = v;
    }
    pts.push([x, haut - perte]);
  }
  return pts;
}

/** A floor that follows the highest evening: it moves only at an evening, a notch up, never down. */
export function plancherDesSoirs(perte: number): Point[] {
  let haut = valeurA(COMPTE, DE);
  const pts: Point[] = [[DE, haut - perte]];
  for (const x of SOIRS_X) {
    const v = valeurA(COMPTE, x);
    if (v <= haut) continue;
    pts.push([x, haut - perte], [x, v - perte]);
    haut = v;
  }
  pts.push([A, haut - perte]);
  return pts;
}

const DEPART = valeurA(COMPTE, DE);
export const PLANCHERS: Readonly<Record<Vue, readonly Point[]>> = {
  fixe: [
    [DE, DEPART - PERTE_MAX],
    [A, DEPART - PERTE_MAX],
  ],
  soirs: plancherDesSoirs(PERTE_MAX),
  equite: cliquet(COMPTE, PERTE_MAX),
};

export const CHAMP_PLANCHER: Champ = { haut: 107, bas: 92.6 };

/** The hand goes from evening to evening: 0 the start, 1 to 4 the evenings ; never between two. */
export const soirA = (t: number): number =>
  Math.round(Math.max(0, Math.min(1, t)) * SOIRS_X.length);
/** Where the hand stands at evening k (0 the start). */
export const xDuSoir = (k: number): number => (k === 0 ? DE : SOIRS_X[k - 1]!);
/** The floor and the margin at evening k (0 the start). */
export const plancherAuSoir = (vue: Vue, k: number): number => valeurA(PLANCHERS[vue], xDuSoir(k));
export const margeAuSoir = (vue: Vue, k: number): number =>
  valeurA(COMPTE, xDuSoir(k)) - plancherAuSoir(vue, k);

/** The numbers the four sentences of the block must say, in order, all read on the drawn lines. */
export function nombresDuPlancher(): number[][] {
  const n = SOIRS_X.length;
  const soirs = SOIRS_X.map((x) => valeurA(COMPTE, x));
  const pic = Math.max(...COMPTE.map(([, v]) => v));
  const xPic = COMPTE.find(([, v]) => v === pic)![0];
  const jourDuPic = SOIRS_X.findIndex((x) => x >= xPic) + 1;
  const baisse = soirs.findIndex((v, i) => i > 0 && v < soirs[i - 1]!) + 1;
  return [
    [1, n, ...soirs, jourDuPic, pic, PERTE_MAX],
    [plancherAuSoir('fixe', n), n, margeAuSoir('fixe', n)],
    [...soirs.map((_, k) => plancherAuSoir('soirs', k + 1)), baisse, n, margeAuSoir('soirs', n)],
    [plancherAuSoir('equite', n), n, soirs[n - 1]!, margeAuSoir('equite', n)],
  ];
}
