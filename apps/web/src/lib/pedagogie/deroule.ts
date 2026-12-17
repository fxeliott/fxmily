import { z } from 'zod';

/**
 * The « déroulé » of an answer: how the member answers (times, pauses, how many times he erases or changes his choice),
 * never the words he erases nor the choice he gives up (wording approved by the owner, privacy policy section 9). Measured
 * by the browser (`deroule-mesure.ts`), so declared, never a proof. Numbers, booleans and null only: no text can be kept by
 * mistake. A
 * malformed déroulé is dropped whole and the answer is stored all the same: a measure never refuses an answer.
 */
export const MS = z.number().int().min(0).max(2_592_000_000); // 30 days: a tab left open is still a number, never a refusal.
export const COMPTE = z.number().int().min(0).max(1_000_000);

/** The déroulé of a written answer (`BlocQuestionLibre`), as sent and as stored. */
export const DerouleEcritSchema = z.strictObject({
  v: z.literal(1),
  avantPremiereFrappeMs: MS.nullable(),
  ecritureMs: MS.nullable(),
  totalMs: MS,
  cacheMs: MS,
  sorties: COMPTE,
  frappes: COMPTE,
  pauses: COMPTE,
  pauseMaxMs: MS,
  effacements: COMPTE,
  caracteresEffaces: COMPTE,
  collages: COMPTE,
  caracteresColles: COMPTE,
  brouillonRepris: z.boolean(),
  essais: COMPTE,
});
export type DerouleEcrit = z.infer<typeof DerouleEcritSchema>;

/**
 * The déroulé of one question with options (the module test, the video question), as sent and as stored. How many
 * times he changed his choice, never WHICH option he gave up: an abandoned choice is kept no more than an erased word ;
 * on a two-option question, where one change would name it, the server keeps none (`derouleDuChoix` of actions.ts).
 */
export const DerouleChoixSchema = z.strictObject({
  v: z.literal(1),
  avantPremierChoixMs: MS.nullable(),
  dernierChoixMs: MS.nullable(),
  changements: COMPTE,
  totalMs: MS,
  cacheMs: MS,
  sorties: COMPTE,
  essais: COMPTE,
});
export type DerouleChoix = z.infer<typeof DerouleChoixSchema>;

/** Reads a déroulé sent by the browser: the parsed value, or null (absent or malformed). Never throws. */
export function lireDeroule<S extends z.ZodType>(schema: S, valeur: unknown): z.infer<S> | null {
  if (valeur === undefined || valeur === null) return null;
  const lu = schema.safeParse(valeur);
  return lu.success ? lu.data : null;
}
