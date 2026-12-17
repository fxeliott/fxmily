/**
 * The numbers of « Tes maîtrises ». The families draw the living light of style A (« la convergence »): its settings by tiers won, the places of the tiers on its plan line. The small
 * relief of the entry is still drawn from paths (SVG, server markup): each tier won lifts its line around that tier's
 * place (II higher than I). PURE: no DOM, no clock. Coordinates live in a box of `LARGEUR` by `HAUTEUR` (x in percent of
 * the line, y in px).
 */
import type { RangPalier } from './maitrises';

export const LARGEUR = 100;
export const HAUTEUR = 72;
/** Where the course ends on the line: what is right of it comes after the formation, drawn far and fading. */
export const FIN_DU_COURS = 46;
/** The place of each tier on the line, I to V. */
export const PLACES: Readonly<Record<RangPalier, number>> = { 1: 14, 2: 34, 3: 58, 4: 74, 5: 90 };
/** How high each tier lifts the line at its place, I to V (II above I). */
export const HAUTEURS: Readonly<Record<RangPalier, number>> = { 1: 24, 2: 33, 3: 36, 4: 40, 5: 44 };

/**
 * Style A, « la convergence »: each family draws the living light, its
 * five tiers on its plan line, this many px into the 72 px drawing (30 %).
 */
export const PLAN_CONVERGENCE_PX = 21.6;

/** The crowd of a family falls less from its plan as its tiers are won: none far, I halfway, II and more nearly on it. */
export function chuteDesPaliers(gagnes: number): number {
  return gagnes >= 2 ? 0.1 : gagnes === 1 ? 0.34 : 0.62;
}

/**
 * The light of a family, as the board he chose drew it: its canvas starts 8 px into the 72 px drawing and runs 10 px
 * under it (74 px), so the plan line at 21.6 px of the drawing is at 13.6 of the canvas ; no bead (the five tiers say
 * where he is), fewer lines and a softer halo than a plate.
 */
export function reglagesFamille(gagnes: number) {
  return {
    horizon: (PLAN_CONVERGENCE_PX - 8) / 74,
    chute: chuteDesPaliers(gagnes),
    perle: -0.5,
    lignes: 44,
    halo: 0.55,
  } as const;
}
const ETALEMENT = 10;

const arrondi = (n: number) => Number(n.toFixed(2));

/** How much the tiers won lift the line at x. */
export function leve(x: number, rangs: readonly RangPalier[]): number {
  return rangs.reduce(
    (s, r) => s + HAUTEURS[r] * Math.exp(-(((x - PLACES[r]) / ETALEMENT) ** 2)),
    0,
  );
}

/**
 * The path from x0 to x1 over a ground at y0, lifted by `echelle` times the tiers. A flat run keeps only its two ends,
 * so a line with nothing won is two points, not two hundred.
 */
export function tracer(
  x0: number,
  x1: number,
  y0: number,
  echelle: number,
  rangs: readonly RangPalier[],
  pas = 2,
): string {
  const pts: [number, number][] = [];
  for (let i = Math.round(x0 * pas); i <= Math.round(x1 * pas); i++) {
    const x = arrondi(i / pas);
    pts.push([x, arrondi(y0 - echelle * leve(x, rangs))]);
  }
  const gardes = pts.filter(
    (p, i) => i === 0 || i === pts.length - 1 || pts[i - 1]![1] !== p[1] || pts[i + 1]![1] !== p[1],
  );
  return 'M' + gardes.map(([x, y]) => `${x} ${y}`).join(' L');
}

/** The span of the line visibly lifted (above `seuil`), or null when nothing is won. */
export function crete(
  rangs: readonly RangPalier[],
  seuil = 0.15,
): readonly [number, number] | null {
  const xs: number[] = [];
  for (let i = 0; i <= LARGEUR * 2; i++) if (leve(i / 2, rangs) > seuil) xs.push(i / 2);
  return xs.length === 0 ? null : [xs[0]!, xs.at(-1)!];
}

const RANGS: readonly RangPalier[] = [1, 2, 3, 4, 5];

export const MINI_HAUTEUR = 80;
export type LigneMini = {
  readonly ligne: string;
  readonly masque: string;
  readonly crete: string | null;
};

/** The small relief of the entry: the eight families stacked, each lifted a third as much, the farthest on top. */
export function miniRelief(familles: readonly (readonly RangPalier[])[]): readonly LigneMini[] {
  return familles.map((gagnes, k) => {
    const rangs = RANGS.filter((r) => gagnes.includes(r));
    const y0 = 18 + k * 8;
    const ligne = tracer(0, LARGEUR, y0, 0.34, rangs);
    const etendue = crete(rangs, 0.4);
    return {
      ligne,
      masque: `${ligne} L${LARGEUR} ${MINI_HAUTEUR} L0 ${MINI_HAUTEUR} Z`,
      crete: etendue ? tracer(etendue[0], etendue[1], y0, 0.34, rangs) : null,
    };
  });
}
