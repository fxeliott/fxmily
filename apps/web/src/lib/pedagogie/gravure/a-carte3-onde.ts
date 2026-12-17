/**
 * The chain of need: a thread of ink let down into water. It leaves the first link as a single line ; from one link to the
 * next it sways wider and closer, opens and takes more ink: a force that grows. Past the last link it is not held any more:
 * it opens, pales and is gone: a force that is lost. Never a bead, never a knot: one plume, from the top of the list to its
 * bottom, one thread in a soft body.
 *
 * It is drawn stretch by stretch, each one from a link to the next, in a box of 44 by 100 whose axis is 0, stretched to the
 * room between the two links. Every thread is upright where two stretches meet, so the join is smooth whatever the room of
 * each one. Under the hand the threads are gathered on the axis, where his mark is ; ahead of it there is nothing yet. Pure
 * and deterministic: the same drawing on the server, in the browser and on paper.
 */
import { courbe, type Point } from '../lumiere';

export const DEMI = 22;
export const LONG = 100;
/** The lines of the plume, from one side to the other: the edges of its body, those of its denser heart, its thread. */
export const FILS = [-1, -0.5, 0, 0.5, 1] as const;
/** The one that is drawn as a line: the others are only where a body ends. */
export const FIL = 2;
/** How far the bundle sways and how far it opens, at the first link and at the last. */
const ELAN = [2, 9.5] as const;
const OUVERT = [0.6, 12] as const;
/** How far past the last link the threads open, times what they were. */
const EPARS = 2.2;
/** The share of the whole travel over which the threads are gathered, above the hand. */
export const PINCE = 0.13;
const PAS = 14;

export const doux = (v: number) => {
  const s = Math.max(0, Math.min(1, v));
  return s * s * (3 - 2 * s);
};
const entre = ([a, b]: readonly [number, number], p: number) => a + (b - a) * p;

/** How strong the pull is at this share of the chain: almost nothing at first, whole just before its end, then it yields. */
export const force = (p: number) => {
  const s = Math.max(0, Math.min(1, p));
  return 0.12 + 0.88 * doux(s / 0.9) ** 1.2 - 0.3 * doux((s - 0.86) / 0.14);
};

/** Where this thread is, in the box, at this share of the whole chain. */
function ici(p: number, fil: number): number {
  const tour = 2 * Math.PI * (0.9 * p + 1.1 * p * p) + 0.3 * fil * p * (1 - p);
  return entre(ELAN, p ** 1.3) * Math.sin(tour) + fil * entre(OUVERT, p ** 1.5);
}
/** How wide the bundle is there, from its outer thread on one side to the one on the other. */
export const largeur = (p: number) => Math.abs(ici(p, 1) - ici(p, -1));

/** Upright at both ends of a stretch. */
const droit = (s: number) => s * s * (3 - 2 * s);

function ligne(fin: number, x: (s: number) => number): string {
  if (!(fin > 0)) return '';
  const points: Point[] = [];
  for (let k = 0; k < PAS; k++) {
    const s = k / PAS;
    if (s >= fin - 0.01) break;
    points.push([x(s), s * LONG]);
  }
  points.push([x(fin), fin * LONG]);
  return courbe(points);
}

/**
 * The threads of this stretch. `main`: how far the hand is from its start, in lengths of this stretch (past 1, the hand has
 * left it) ; `pince`: the length over which they are gathered above the hand, in the same unit ; 0, they are not.
 */
export function faisceau(i: number, total: number, main = 1, pince = 0): readonly string[] {
  const fin = Math.max(0, Math.min(1, main));
  return FILS.map((fil) =>
    ligne(fin, (s) => {
      const tenu = pince > 0 ? doux((main - s) / pince) : 1;
      return tenu * ici((i + droit(s)) / Math.max(1, total), fil);
    }),
  );
}

/** Past the last link: it opens and turns away, on both sides. */
export function perdu(): readonly string[] {
  return FILS.map((fil, k) =>
    ligne(1 - 0.26 * Math.abs(fil), (s) => {
      const part = s ** 1.7;
      const sort = fil * (EPARS - 1) * OUVERT[1] * part;
      return ici(1, fil) + sort + (2.5 + 1.5 * Math.abs(fil)) * part * Math.sin(s * 4.6 + 2.2 * k);
    }),
  );
}

/** The soft body between two lines of the plume, the outer ones (0) or the inner ones (1) ; '' when there is none. */
export function voile(fils: readonly string[], rang: 0 | 1): string {
  const [un, autre] = [fils[rang] ?? '', fils[fils.length - 1 - rang] ?? ''];
  if (!un || !autre) return '';
  return `${un}L${envers(autre)}Z`;
}

/** The same curve, drawn from its end: « x y C ... ». */
function envers(d: string): string {
  const n = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const p: string[] = [];
  for (let k = n.length - 2; k >= 0; k -= 2) p.push(`${n[k]} ${n[k + 1]}`);
  const [debut, ...suite] = p;
  const courbes: string[] = [];
  for (let k = 0; k + 2 < suite.length; k += 3) courbes.push(`C${suite.slice(k, k + 3).join(' ')}`);
  return `${debut}${courbes.join('')}`;
}
