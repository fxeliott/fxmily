/**
 * The small markets of the table: three pushes of the sellers, told by their size or by their form. Two candles a push, or
 * more where it goes by small steps back ; a pull-back is two candles of the buyers and takes back half of its push, so it is
 * never taken for a step back. Pure and deterministic, y going down.
 */
import type { Bougie, Champ } from './b-carte5-bougie';
import { marche } from './m4a-marche';

const PAS = 11;
export interface Petit {
  readonly champ: Champ;
  readonly bougies: readonly Bougie[];
}
/** A push that goes straight, of this size. */
const droite = (y: number, taille: number): number[] => [y + taille * 0.52, y + taille];
/** The same size, with this many steps back on the way. */
function reculs(y: number, taille: number, n: number): number[] {
  const recul = taille * 0.24;
  const pas = (taille + recul * n) / (n + 1);
  return Array.from({ length: 2 * n + 1 }, (_, i) =>
    i % 2 === 0 ? y + pas * (i / 2 + 1) - recul * (i / 2) : y + (pas - recul) * ((i + 1) / 2),
  );
}
const HAUT = 6;
const HAUTEUR = 98;
/** What a pull-back takes back of its push, and where its closes fall. */
const REPRISE = 0.5;
const REMONTE = [0.54, 1] as const;
function petit(poussees: readonly ((y: number) => number[])[]): Petit {
  let y: number = HAUT;
  const jambes = poussees.flatMap((p, k) => {
    const descend = p(y);
    const creux = descend[descend.length - 1]!;
    const reprise = (creux - y) * REPRISE;
    if (k === poussees.length - 1) return [descend];
    y = creux - reprise;
    return [descend, REMONTE.map((part) => creux - reprise * part)];
  });
  const bougies = marche(HAUT, jambes, { pas: PAS, meche: 3 });
  return { champ: { largeur: PAS * bougies.length, hauteur: HAUTEUR, demi: 3.8 }, bougies };
}
const trois = (tailles: readonly number[]) =>
  petit(tailles.map((taille) => (y: number) => droite(y, taille)));

/** Larger and larger, equal, smaller and smaller. */
export const TAILLES = [trois([26, 38, 56]), trois([42, 42, 42]), trois([62, 40, 24])];
/** The size of each push of a small market, in order. */
export const FORCES = [
  trois([42, 42, 42]),
  petit([0, 1, 2].map((n) => (y: number) => (n === 0 ? droite(y, 42) : reculs(y, 42, n)))),
];
