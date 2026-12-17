import { aire, courbe, type Point } from '@/lib/pedagogie/lumiere';

/**
 * Card 8, « what can leave, what stays »: a fish, a water, a rod, and the line that goes on from its tip. Nothing but
 * smooth curves and the ground under them ; pure and deterministic, made once for the page (`uneFois`).
 *
 * The fish is one full shape under the water, near the line. The rod comes in from the right, lying low, out of nothing. The
 * line falls from its tip, almost straight, a faint S in it: the angle between the two is what makes a rod of it, and not an arch. What
 * stays when the ink goes out is the blue line.
 */

export interface Vague {
  /** The crest, and the ground under it, from one side of the box to beyond the other. */
  crete: string;
  fond: string;
  /** Where its light starts (the crest at its highest) and where it has faded. */
  haut: number;
  bas: number;
  /** Its crest, point by point. */
  points: readonly Point[];
}

export interface Format {
  nom: 'large' | 'etroit';
  boite: readonly [largeur: number, hauteur: number];
  poisson: { x: number; y: number; e: number; tour: number };
  /** The rod, one pull from its butt (under the box) to its tip ; its width at the butt. */
  canne: readonly [Point, Point, Point, Point];
  gros: number;
  /** Where the line enters the water, and the two pulls that carry it there. */
  entree: Point;
  tire: readonly [Point, Point];
  /** Each wave, from the farthest: its level, its height, its length, its start. */
  eau: readonly (readonly [niveau: number, hauteur: number, longueur: number, depart: number])[];
}

export const FORMATS: readonly Format[] = [
  {
    nom: 'large',
    boite: [880, 340],
    poisson: { x: 292, y: 271, e: 1.04, tour: -4 },
    canne: [
      [900, 240],
      [784, 186],
      [620, 114],
      [474, 100],
    ],
    gros: 10,
    entree: [408, 241],
    tire: [
      [469, 146],
      [411, 190],
    ],
    eau: [
      [218, 5, 560, 2.6],
      [243, 10, 720, 4.6],
      [296, 14, 880, 0.9],
    ],
  },
  {
    nom: 'etroit',
    boite: [350, 320],
    poisson: { x: 84, y: 252, e: 0.9, tour: -4 },
    canne: [
      [364, 190],
      [322, 156],
      [268, 112],
      [204, 102],
    ],
    gros: 8,
    entree: [158, 230],
    tire: [
      [200, 142],
      [157, 188],
    ],
    eau: [
      [208, 4, 250, 2.6],
      [231, 8, 310, 4.6],
      [275, 11, 370, 0.9],
    ],
  },
];

/** How far the water is drawn beyond the box: it flows under the hand, and never shows its end. */
export const AU_DELA = 120;
const PAS = 30;

/** The wave that carries his light, once the rest has gone: the one the line has just crossed. */
export const SA_VAGUE = 1;

/** The waves, from the farthest to the nearest. */
export function vagues(f: Format): Vague[] {
  const [l, h] = f.boite;
  return f.eau.map(([niveau, hauteur, longueur, depart], k) => {
    const points: Point[] = [];
    for (let x = -AU_DELA; x <= l + AU_DELA; x += PAS) {
      const a = (x / longueur) * Math.PI * 2 + depart;
      points.push([x, niveau + hauteur * (0.75 * Math.sin(a) + 0.25 * Math.sin(a * 0.43 + k))]);
    }
    const haut = Math.min(...points.map(([, y]) => y));
    return {
      crete: courbe(points),
      fond: aire(points, h + 20),
      haut,
      bas: haut + 70 + k * 10,
      points,
    };
  });
}

/** How thick the rod is, from its butt (0) to its tip (1). */
export function epaisseur(f: Format, part: number): number {
  return 2 + (f.gros - 2) * (1 - part) ** 1.3;
}

/** A point of the rod, from its butt (0) to its tip (1). */
export function surLaCanne(f: Format, part: number): Point {
  const [a, b, c, d] = f.canne;
  const q = 1 - part;
  const en = (k: 0 | 1) =>
    q ** 3 * a[k] + 3 * q * q * part * b[k] + 3 * q * part * part * c[k] + part ** 3 * d[k];
  return [en(0), en(1)];
}

/** The rod comes out of nothing: how far from the right side of the box it stands in full. */
export const SORTIE = 72;

/** The rod: a full shape, from its thick end to a fine tip. */
const COUPES = 24;
export function canne(f: Format): string {
  const c = Array.from({ length: COUPES + 1 }, (_, i) => surLaCanne(f, i / COUPES));
  const bord = (sens: number) =>
    c.map(([x, y], i): Point => {
      const avant = c[i - 1] ?? c[i]!;
      const apres = c[i + 1] ?? c[i]!;
      const [dx, dy] = [apres[0] - avant[0], apres[1] - avant[1]];
      const e = (sens * epaisseur(f, i / COUPES)) / 2 / Math.hypot(dx, dy);
      return [x - dy * e, y + dx * e];
    });
  return `${courbe(bord(1))}L${courbe(bord(-1).reverse()).slice(1)}Z`;
}

const n = (v: number) => Number(v.toFixed(2)).toString();

/** The line: from the tip of the rod, along it, down to the water. */
export function fil(f: Format): string {
  const pointe = f.canne[3];
  const [a, b] = f.tire;
  const s = (p: Point) => `${n(p[0])} ${n(p[1])}`;
  return `M${s(pointe)}C${s(a)} ${s(b)} ${s(f.entree)}`;
}

/** The fish, 92 units long, its head to the line: an almond and a tail as high as it, one closed curve, and nothing on it. */
export const CONTOUR: readonly Point[] = [
  [46, 0],
  [39, -7],
  [25, -12.5],
  [8, -14.5],
  [-8, -12],
  [-20, -6.5],
  [-27, -3],
  [-34, -7.5],
  [-42, -14.5],
  [-46, -14],
  [-43, -6],
  [-41, 0],
  [-43, 6],
  [-46, 14],
  [-42, 14.5],
  [-34, 7.5],
  [-27, 3],
  [-20, 6.5],
  [-8, 12],
  [8, 14.5],
  [25, 12.5],
  [39, 7],
];

/** A smooth closed curve through every point: the open one goes beyond its seam on both sides, which is cut out. */
export function boucle(points: readonly Point[]): string {
  const k = points.length;
  const d = courbe([points[k - 1]!, ...points, points[0]!, points[1]!]);
  const morceaux = d.slice(1).split('C');
  const depart = morceaux[1]!.split(' ').slice(-2).join(' ');
  return `M${depart}C${morceaux.slice(2, -1).join('C')}Z`;
}

/** It stands in its scene: its points are turned, not its group, so its light comes from above. */
export function contour(f: Format): Point[] {
  const { x, y, e, tour } = f.poisson;
  const [cos, sin] = [Math.cos((tour * Math.PI) / 180) * e, Math.sin((tour * Math.PI) / 180) * e];
  return CONTOUR.map(([u, v]): Point => [x + u * cos - v * sin, y + u * sin + v * cos]);
}

export function poisson(f: Format): string {
  return boucle(contour(f));
}

/** A drawing is made once for the page, at its first sight: never at the loading of the file. */
const faits = new Map<string, unknown>();
export function uneFois<T>(nom: string, faire: () => T): T {
  if (!faits.has(nom)) faits.set(nom, faire());
  return faits.get(nom) as T;
}
