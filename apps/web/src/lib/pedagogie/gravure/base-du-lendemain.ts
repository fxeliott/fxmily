import type { Point } from '@/lib/pedagogie/lumiere';

/**
 * The day's base, in a field of 1000 by 270. Every height is computed from the numbers the block itself says (balance,
 * equity, base, the morning after): the drawing cannot say anything else than its words. The limit of the day is the one
 * of the card's fictional firm, 5 % of the base ; it is never written, it is where the light of the margin ends.
 */
export const LARGE = 1000;
export const HAUT = 270;
export const DE = 40;
export const A = 960;
/** The hour of the reset. */
export const BASCULE = 400;
const Y_BASE = 56;
const ECART = 106;
const PART_DU_JOUR = 0.05;

export interface Nombres {
  solde: number;
  equite: number;
  base: number;
  matin: number;
}
export interface Trace {
  /** The equity, from the day before to the morning after. */
  equite: Point[];
  /** The same, from the reset on. */
  apres: Point[];
  ySolde: number;
  yBase: number;
  yMatin: number;
  yLimite: number;
}

/** Where the beam of the hand stops: on the balance before the reset, where the day's light ends after it. */
export const sol = (trace: Trace, t: number): number =>
  DE + (A - DE) * t < BASCULE ? trace.ySolde : trace.yLimite;

/** null when the numbers do not tell this story: a gain still open, the higher of the two kept, then the gain gone. */
export function tracer({ solde, equite, base, matin }: Nombres): Trace | null {
  if (!(equite > solde && base === Math.max(solde, equite) && matin < base && matin > 0))
    return null;
  const limite = base * (1 - PART_DU_JOUR);
  if (matin <= limite) return null;
  const y = (v: number) => Y_BASE + ((base - v) * ECART) / (base - solde);
  const monte = (x: number, part: number): Point => [x, y(solde + (equite - solde) * part)];
  const tombe = (x: number, part: number): Point => [x, y(matin + (equite - matin) * part)];
  const avant = [
    monte(DE, 0),
    monte(110, 0),
    monte(170, 0.2),
    monte(225, 0.14),
    monte(290, 0.62),
    monte(345, 0.9),
  ];
  const apres = [
    monte(BASCULE, 1),
    tombe(455, 0.9),
    tombe(520, 0.6),
    tombe(590, 0.28),
    tombe(670, 0.17),
    tombe(760, 0.06),
    tombe(860, 0),
    tombe(A, 0),
  ];
  return {
    equite: [...avant, ...apres],
    apres,
    ySolde: y(solde),
    yBase: y(base),
    yMatin: y(matin),
    yLimite: y(limite),
  };
}
