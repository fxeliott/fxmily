/**
 * Card 4, the trading: who is in front of him. Four thick bands, there before he comes in, press down one after the other as
 * he goes on. He does not move: one level line, always the same, under them all ; what closes down is the light between
 * them and his line, the room left to him. In a box of 320 by 200. Pure and deterministic: the same drawing on the server,
 * in the browser and on paper.
 */
import { aire, courbe, type Point } from '../lumiere';

export const LARGE = 320;
export const HAUT = 200;
/** Where his line starts and ends, as the placement's beside it. */
export const DE = 24;
export const A = 296;
/** His line: one height, from the first moment to the last. */
export const TOI = 164;
/** The bands, from the thickest down: how thick each one is once it presses, and the share of it there from the start. */
const EPAISSEURS = [35, 33, 31, 29] as const;
const AVANT = 0.7;
/** What is left between two of them, and over the first one. */
const JEU = 4;
/** Where the light of his room has gone out. */
const SOL = 200;
/** When the first one presses, how long after it the next one does, and how long each one takes. */
const ENTREE = [0.04, 0.2, 0.36] as const;

const doux = (v: number) => {
  const s = Math.max(0, Math.min(1, v));
  return s * s * (3 - 2 * s);
};
/** How much of its thickness a band has here: thin where it comes from, whole from the middle on, where its name is. */
const ouvert = (x: number) => 0.4 + 0.6 * doux(x / 190);
const houle = (x: number) => 2.2 * Math.sin((x / LARGE) * Math.PI * 1.7 + 0.5);

/** How much this band presses at this moment, from 0 to 1. */
export const venue = (k: number, t: number) => doux((t - ENTREE[0] - k * ENTREE[1]) / ENTREE[2]);
const epaisseur = (k: number, t: number) => EPAISSEURS[k]! * (AVANT + (1 - AVANT) * venue(k, t));

/** The top of this band, and its bottom, at this abscissa. */
function bords(k: number, x: number, t: number): readonly [number, number] {
  const f = ouvert(x);
  let haut = 24 - 20 * f + houle(x);
  for (let j = 0; j < k; j++) haut += (epaisseur(j, t) + JEU) * f;
  return [haut, haut + epaisseur(k, t) * f];
}
/** Where the last of them ends: the ceiling of his room. */
export const plafond = (x: number, t: number) => bords(EPAISSEURS.length - 1, x, t)[1];

const n = (v: number) => Number(v.toFixed(2)).toString();
const PAS = 12;
const suivre = (de: number, a: number, y: (x: number) => number): Point[] =>
  Array.from({ length: PAS + 1 }, (_, i): Point => {
    const x = de + ((a - de) * i) / PAS;
    return [x, y(x)];
  });

export interface Bande {
  readonly d: string;
  /** Its lower edge, what presses: a curve of its own. */
  readonly front: string;
  /** The height of its name, in share of the field: a little over the middle, so no letter comes down on its front. */
  readonly y: number;
}
export interface Place {
  readonly bandes: readonly Bande[];
  /** The light he stands in, up to them ; it is round him, wherever he is, and smaller as they press. */
  readonly lumiere: string;
  readonly rond: string;
}

/** His line. */
export const LIGNE = courbe(suivre(DE, A, () => TOI));

/** The whole drawing at this moment. */
export function place(t: number): Place {
  const bandes = EPAISSEURS.map((_, k): Bande => {
    const haut = suivre(0, LARGE, (x) => bords(k, x, t)[0]);
    const bas = suivre(0, LARGE, (x) => bords(k, x, t)[1]);
    const [h, b] = bords(k, 262, t);
    return {
      d: `${courbe(haut)}L${courbe([...bas].reverse()).slice(1)}Z`,
      front: courbe(bas),
      y: (0.56 * h + 0.44 * b) / HAUT,
    };
  });
  const s = Math.max(0, Math.min(1, t));
  const reste = TOI - plafond(DE + (A - DE) * s, s);
  // Near the end it closes down faster than the field does: whole on both sides of him, so it stays centred on him.
  const large = 138 - 34 * s - 58 * doux((s - 0.6) / 0.4);
  return {
    bandes,
    rond: `translate(${n(DE + (A - DE) * s)} ${TOI - 6}) scale(${n(large)} ${n(Math.min(40, 18 + reste * 0.4))})`,
    lumiere: aire(
      suivre(-DE, LARGE + DE, (x) => plafond(Math.max(0, x), t)),
      SOL,
    ),
  };
}

/** The placement beside it: it goes over its start and under it, more than once, and ends where it began: time goes by, and
    nothing is promised. */
const PLACEMENT: readonly Point[] = [
  [24, 122],
  [52, 119],
  [80, 110],
  [106, 114],
  [134, 139],
  [160, 141],
  [190, 114],
  [214, 101],
  [240, 110],
  [264, 128],
  [282, 127],
  [296, 121],
];
export const COURBE = courbe(PLACEMENT);
export const AIRE = aire(PLACEMENT, 182);
