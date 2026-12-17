import type { Bougie, Champ } from './b-carte5-bougie';

/**
 * A gap, then the candle that takes it in: the same market twice, in shares of its field (the price rises when `y` falls).
 * The candle after the gap opens under the last close. The indicator moves its open up to that close, and nothing else: its
 * close, its high and its low stay. If it finished above, the gap becomes a wick ; if it went on down, it becomes body.
 */
export const CHAMP: Champ = { largeur: 100, hauteur: 100, demi: 4.5 };
/** The close before, and the open of the candle as the market drew it. */
export const CLOTURE = 46;
export const OUVERTURE = 66;
/** The market before the gap: each candle opens at the close of the one before. */
export const AVANT: readonly Bougie[] = [
  { x: 13, ouvre: 33, ferme: 21, haut: 17, bas: 37 },
  { x: 29, ouvre: 21, ferme: 35, haut: 18, bas: 39 },
  { x: 45, ouvre: 35, ferme: CLOTURE, haut: 31, bas: 50 },
];
const X = 78.5;
export const CAS = {
  meche: { x: X, ferme: 14, haut: 8, bas: 74 },
  corps: { x: X, ferme: 91, haut: 63, bas: 96 },
} as const;
export type Cas = keyof typeof CAS;

/** The very beginning and the very end are held still, so each of the two states can be read. */
const REPOS = 0.06;
const part = (t: number) => Math.max(0, Math.min(1, (t - REPOS) / (1 - 2 * REPOS)));

/** Where the candle opens at this share of the time: at its own open, then at the close before. */
export const ouvertureA = (t: number) => OUVERTURE + (CLOTURE - OUVERTURE) * part(t);
/** The candle after the gap, at this share of the time. */
export const apresA = (cas: Cas, t: number): Bougie => ({ ...CAS[cas], ouvre: ouvertureA(t) });

const n = (v: number) => Number(v.toFixed(2)).toString();
const DE = AVANT[AVANT.length - 1]!.x + CHAMP.demi;
const A = X - CHAMP.demi;
/** From the close before to the open: a slope over the gap, flat once there is none. It falls early: the gap has its word over it. */
export function pente(ouvre: number): string {
  const a = (part: number) => n(DE + (A - DE) * part);
  return `M${n(DE)} ${n(CLOTURE)}C${a(0.3)} ${n(CLOTURE)} ${a(0.45)} ${n(ouvre)} ${n(A)} ${n(ouvre)}`;
}
/** The gap itself, between the close before and that slope ; closed. */
export const vide = (ouvre: number) => `${pente(ouvre)}V${n(CLOTURE)}Z`;
/** Where the mark of the open stands. */
export const REPERE_X = A;
