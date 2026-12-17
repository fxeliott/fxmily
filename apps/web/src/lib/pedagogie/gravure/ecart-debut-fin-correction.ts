/**
 * A fall measured: each push, what its pull-back takes back, and the gap left between where the push started and where the
 * pull-back ended. Built from the numbers of the block itself, to scale ; nothing is measured here that he does not read
 * there. Pure and deterministic.
 */
import type { Bougie, Champ } from './b-carte5-bougie';
import { marche, prixA } from './m4a-marche';

export interface Mesure {
  readonly poussee: number;
  readonly reprise: number;
}

/** What a line of the block says, its push then what is taken back ; null when it says something else. */
export function mesureDe(ligne: string): Mesure | null {
  const m = /(\d+) pips\D+(\d+)/.exec(ligne);
  if (!m) return null;
  const [poussee, reprise] = [Number(m[1]), Number(m[2])];
  return poussee > 0 && reprise > 0 && reprise <= poussee ? { poussee, reprise } : null;
}

/**
 * Where the closes of a leg fall, in shares of it. The pushes are less and less direct, the pull-backs less and less built: a
 * channel, one step back, then none. Nine candles a wave.
 */
const POUSSEES = [
  [0.36, 0.7, 1],
  [0.3, 0.56, 0.84, 1],
  [0.34, 0.26, 0.6, 0.84, 1],
] as const;
const REPRISES = [
  [0.44, 0.24, 0.7, 0.46, 0.84, 1],
  [0.3, 0.54, 0.44, 0.8, 1],
  [0.3, 0.58, 0.84, 1],
] as const;
export const BOUGIES_PAR_VAGUE = 9;
const PAS = 10;

export interface Vague {
  /** Where the push starts, where it ends, where its pull-back ends. */
  readonly debut: number;
  readonly creux: number;
  readonly fin: number;
}
export interface Descente {
  readonly champ: Champ;
  readonly bougies: readonly Bougie[];
  readonly vagues: readonly Vague[];
}

/** The fall, to scale ; null without a wave. */
export function descente(mesures: readonly Mesure[]): Descente | null {
  if (mesures.length === 0) return null;
  let prix = 0;
  const brutes = mesures.map(({ poussee, reprise }): Vague => {
    const debut = prix;
    const creux = debut + poussee;
    prix = creux - reprise;
    return { debut, creux, fin: prix };
  });
  const bas = Math.max(...brutes.map((v) => v.creux));
  const marge = bas * 0.06;
  const vagues = brutes.map((v) => ({
    debut: v.debut + marge,
    creux: v.creux + marge,
    fin: v.fin + marge,
  }));
  const bougies = marche(
    marge,
    vagues.flatMap(({ debut, creux, fin }, k) => [
      POUSSEES[k % 3]!.map((p) => debut + (creux - debut) * p),
      REPRISES[k % 3]!.map((p) => creux + (fin - creux) * p),
    ]),
    { pas: PAS, meche: bas * 0.022 },
  );
  return {
    champ: { largeur: PAS * bougies.length, hauteur: bas + 2 * marge, demi: 3.4 },
    bougies,
    vagues,
  };
}

/** A wave under the hand: how far it has gone, where the price is ; null before it starts. */
export function vagueA(
  d: Descente,
  rang: number,
  t: number,
): { readonly part: number; readonly prix: number } | null {
  const part = Math.min(1, t * d.vagues.length - rang);
  if (part <= 0) return null;
  return { part, prix: part >= 1 ? d.vagues[rang]!.fin : prixA(d.bougies, t) };
}
