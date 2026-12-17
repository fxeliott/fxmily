/**
 * Card 7, what the light of the simulator is made of. Nothing here is chosen for the eye: every value is one the engine
 * (simulateur.ts) holds. Pure and deterministic.
 */
import type { Point } from '../lumiere';

/** What one trade can do to the account: down to `bas` if it loses, up to `haut` if it wins. */
export interface EnJeu {
  bas: number;
  haut: number;
}

/**
 * What is at stake at each trade played, read from the account itself: the size the engine used, from the account before
 * the trade and the losses in a row before it. The account after the trade is one of the two ends.
 */
export function enJeu(
  capital: readonly number[],
  issues: readonly boolean[],
  risquePct: number,
  gainEnR: number,
  double: boolean,
): EnJeu[] {
  let pertes = 0;
  return issues.map((gagne, i) => {
    const avant = capital[i]!;
    const mise = Math.min(avant, (avant * risquePct * (double ? 2 ** pertes : 1)) / 100);
    pertes = gagne ? 0 : pertes + 1;
    return { bas: avant - mise, haut: avant + mise * gainEnR };
  });
}

const n = (v: number) => Number(v.toFixed(2)).toString();
const ligne = (points: readonly Point[]) => points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L');

/** Under this account (100 = the start) the drawing is on its floor: an account that is gone has no height. */
export const PLANCHER = 12.5;

/**
 * The height of an account in the drawing, between its top and its floor. A fall of half is as tall whatever the account
 * was before it: a doubled size shows its falls, its luck never flattens the other path, and nothing that is at stake
 * leaves the drawing. The level of the start is always inside.
 */
export function echelle(
  valeurs: readonly number[],
  dessus: number,
  sol: number,
): (v: number) => number {
  const hauteur = (v: number) => Math.log2(Math.max(PLANCHER, v) / 100);
  let max = 0;
  let min = 0;
  for (const v of valeurs) {
    max = Math.max(max, hauteur(v));
    min = Math.min(min, hauteur(v));
  }
  return (v) => dessus + ((max - hauteur(v)) / (max - min || 1)) * (sol - dessus);
}

/**
 * The body of light around the path: what is at stake, from its top to its bottom, at the middle of each trade, closed on
 * the account at both ends. It swells with the size and closes when the size comes back ; '' before the first trade.
 */
export function corpsEnJeu(
  mises: readonly EnJeu[],
  capital: readonly number[],
  x: (j: number) => number,
  y: (v: number) => number,
  vus: number,
): string {
  const k = Math.min(vus, mises.length);
  if (k < 1) return '';
  const debut: Point = [x(0), y(capital[0]!)];
  const bout: Point = [x(k), y(capital[k]!)];
  const dessus: Point[] = mises.slice(0, k).map((m, i) => [x(i + 0.5), y(m.haut)]);
  const dessous: Point[] = mises.slice(0, k).map((m, i) => [x(i + 0.5), y(m.bas)]);
  return `M${ligne([debut, ...dessus, bout, ...dessous.reverse()])}Z`;
}

/** One account of the hundred: where its round stands, whether it was emptied, whether it is his. */
export interface Sort {
  cx: number;
  cy: number;
  vide: boolean;
  tien: boolean;
}

/**
 * What became of the hundred accounts: one round each, column by column, those that were emptied first, so their share is
 * the share of the width. His own stands at the edge of its side.
 */
export function sorts(vides: number, tienVide: boolean, largeur: number): Sort[] {
  const rangees = largeur >= 560 ? 2 : 4;
  const pas = (largeur * rangees) / 100;
  const tien = tienVide ? vides - 1 : vides;
  return Array.from({ length: 100 }, (_, i) => ({
    cx: (Math.floor(i / rangees) + 0.5) * pas,
    cy: ((i % rangees) + 0.5) * Math.min(pas, 18),
    vide: i < vides,
    tien: i === tien,
  }));
}

/** The hollow of the worst fall: under the level of its high, from the high until the account is back there, or the end. */
export function creuxDe(
  capital: readonly number[],
  sommet: number,
  creux: number,
  x: (j: number) => number,
  y: (v: number) => number,
): string {
  if (creux <= sommet) return '';
  const haut = y(capital[sommet]!);
  const chemin: Point[] = [];
  let j = sommet;
  for (; j < capital.length && (j <= creux || capital[j]! < capital[sommet]!); j++)
    chemin.push([x(j), y(capital[j]!)]);
  const retour = Math.min(j, capital.length - 1);
  return `M${ligne([...chemin, [x(retour), haut]])}Z`;
}

/** A dot of the hundred paths: its radius, the step between two rows, and how many stand side by side in their column. */
export interface Grain {
  r: number;
  pas: number;
  parRang: number;
}

/**
 * The hundred dots, at the width of the drawing: the biggest round dots that all stay apart. A column is 2 % of the axis ;
 * a tall pile stands two or three dots wide inside its own column, so every path is one dot and none leaves its place.
 */
export function grain(largeur: number, plusHaute: number): Grain {
  const large = largeur >= 640;
  const colonne = largeur / 50;
  const choix = [1, 2, 3].map((parRang) => {
    const rangs = Math.max(1, Math.ceil(plusHaute / parRang));
    const pas = Math.min(colonne / parRang, (large ? 220 : 150) / rangs);
    return { r: Math.min(large ? 7 : 4, (colonne / parRang) * 0.44, pas * 0.46), pas, parRang };
  });
  return choix.reduce((a, b) => (b.r > a.r ? b : a));
}

/** Where a dot stands in its pile: how far into its column (0 to 1), and its row from the ground. */
export function placeDuGrain(rang: number, parRang: number): { part: number; rangee: number } {
  return { part: ((rang % parRang) + 0.5) / parRang, rangee: Math.floor(rang / parRang) };
}
