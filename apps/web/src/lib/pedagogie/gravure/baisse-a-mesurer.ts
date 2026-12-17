/**
 * A fictive fall to measure, in pips: every turn stands on a mark of the scale, so what he reads is whole. Nothing here is
 * drawn as a measure. Pure and deterministic, y going down.
 */
import { marche } from './m4a-marche';

/**
 * Where the fall starts, then the closes of each leg: a push, its pull-back, three times. Each pull-back is less built than the
 * one before: a channel, one step back, then none.
 */
const DEPART = 22;
const JAMBES = [
  [9, 0],
  [26, 47, 73, 90],
  [79, 87, 75, 84, 72, 80, 70],
  [94, 110, 137, 150],
  [139, 127, 133, 121, 110],
  [128, 122, 145, 160],
  [149, 131, 120],
] as const;
/** Every turn, in order: the top, then low and high by turns. */
export const TOURNANTS = JAMBES.map((j) => j[j.length - 1]!);
const AU_DESSUS = 10;
const HAUTEUR = 180;
export const GRADUATION = 10;
/** Every mark of the scale, in the units of the field, and those that are longer, to count by five. */
export const TRAITS = Array.from({ length: HAUTEUR / GRADUATION - 1 }, (_, i) => {
  const y = (i + 1) * GRADUATION;
  return { y, long: (y - AU_DESSUS) % (5 * GRADUATION) === 0 };
});
const PAS = 10;
export const BOUGIES = marche(
  DEPART + AU_DESSUS,
  JAMBES.map((j) => j.map((v) => v + AU_DESSUS)),
  { pas: PAS, meche: 4.5 },
);
export const CHAMP = { largeur: PAS * BOUGIES.length, hauteur: HAUTEUR, demi: 3.4 } as const;
/** A price of the field, in pips under the start of the fall. */
export const enPips = (y: number) => y - AU_DESSUS;
