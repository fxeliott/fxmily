/**
 * Two paths from one start, as smooth curves in a box of 300 by 160 stretched to its place. Pure and deterministic: the
 * same drawing on the server and in the browser. A height counts from the top: the higher the path, the smaller it is.
 */
import { courbe, type Point } from '../lumiere';

export const LARGEUR = 300;
export const HAUTEUR = 160;
/** The three months of the quick path: the moment it is the highest. */
export const SOMMET = 40 / LARGEUR;
const DEPART = 104;

const releve = (pas: number, hauteur: (t: number) => number): readonly Point[] =>
  Array.from({ length: pas + 1 }, (_, i): Point => [(i / pas) * LARGEUR, hauteur(i / pas)]);
/** The quick path: up for three months, then down, below its start. */
export const VENDRE = releve(180, (t) => {
  const u = t / SOMMET;
  const s = Math.max(0, (t - SOMMET) / (1 - SOMMET));
  return DEPART - 66 * u * u * Math.exp(2 * (1 - u)) + 38 * s * s * (3 - 2 * s);
});
/** The patient path: slow, and it keeps climbing. */
export const PRODUIT = releve(12, (t) => DEPART - 86 * t ** 1.8);

/** The height of a curve of `courbe()` at this share of its width. */
export function hauteurA(points: readonly Point[], t: number): number {
  const x = Math.max(0, Math.min(1, t)) * LARGEUR;
  let i = 1;
  while (i < points.length - 1 && points[i]![0] < x) i++;
  const [a, b] = [points[i - 1]!, points[i]!];
  const [avant, apres] = [points[i - 2] ?? a, points[i + 1] ?? b];
  const lire = (c: 0 | 1, s: number) => {
    const [p, q] = [a[c] + (b[c] - avant[c]) / 6, b[c] - (apres[c] - a[c]) / 6];
    return (1 - s) ** 3 * a[c] + 3 * (1 - s) ** 2 * s * p + 3 * (1 - s) * s * s * q + s ** 3 * b[c];
  };
  let bas = 0;
  let haut = 1;
  for (let k = 0; k < 22; k++) {
    const milieu = (bas + haut) / 2;
    if (lire(0, milieu) < x) bas = milieu;
    else haut = milieu;
  }
  return lire(1, (bas + haut) / 2);
}

export interface DeuxChemins {
  readonly vendre: string;
  readonly produit: string;
  /** All that lies between them, from their start to the last day, closed. */
  readonly entre: string;
}

let trace: DeuxChemins | null = null;
/** Worked out when the drawing is first shown, once. */
export const deuxChemins = (): DeuxChemins =>
  (trace ??= {
    vendre: courbe(VENDRE),
    produit: courbe(PRODUIT),
    entre: `${courbe(VENDRE)}L${courbe([...PRODUIT].reverse()).slice(1)}Z`,
  });
