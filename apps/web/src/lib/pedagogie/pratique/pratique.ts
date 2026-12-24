import { z } from 'zod';

import { etatModule, type ActesModule } from '@/lib/pedagogie/etats';
import { moduleParcours, type ModuleId } from '@/lib/pedagogie/parcours';

import {
  BougiesExerciceSchema,
  ExerciceSchema,
  noteDuProcessus,
  type BougiesExercice,
  type Exercice,
  type NoteProcessus,
} from './exercice';

/**
 * The practice on a real market as a page of the formation: the rules the pages and the action share, pure. The
 * exercises come from the private course (family `pratique`, scripts/pedagogie/chargeur.mjs), one row per exercise.
 */

/** The module after which the practice opens (chargeur.mjs `MODULE_PRATIQUE`, the same value). */
export const MODULE_PRATIQUE: ModuleId = 'analyse-technique-et-gestion';
/** The unit key of every play in the journal (`exercice_joue`): the exercise is named in the payload. */
export const CLE_PRATIQUE = 'pratique';

const AUCUN_ACTE: ActesModule = { soumis: new Set(), videoValidee: false };

/** Open when every step of module 5 is submitted (its state `depose` or `valide`), as the module after it would be. */
export function pratiqueOuverte(actes: Readonly<Partial<Record<ModuleId, ActesModule>>>): boolean {
  const etat = etatModule(moduleParcours(MODULE_PRATIQUE), actes[MODULE_PRATIQUE] ?? AUCUN_ACTE);
  return etat === 'depose' || etat === 'valide';
}

export interface ExerciceServi {
  readonly id: string;
  readonly exercice: Exercice;
  readonly bougies: BougiesExercice;
  /** The hash of the stored row: the journal carries the content he played. */
  readonly hash: string;
}

const Corps = z.strictObject({ exercice: ExerciceSchema, bougies: BougiesExerciceSchema });

/** One stored row as the app serves it ; null when the app cannot draw it (out of its schema, or another id). */
export function lireLigne(ligne: {
  contentKey: string;
  body: unknown;
  hash: string;
}): ExerciceServi | null {
  const r = Corps.safeParse(ligne.body);
  if (!r.success || r.data.exercice.id !== ligne.contentKey) return null;
  const { exercice, bougies } = r.data;
  if (bougies.instrument !== exercice.marche.instrument || bougies.coupe !== exercice.marche.coupe)
    return null;
  return { id: ligne.contentKey, exercice, bougies, hash: ligne.hash };
}

/** The order of the list: the easiest first, then by id (never by what a member did). */
export const dansLOrdre = <T extends { id: string; exercice: Pick<Exercice, 'difficulte'> }>(
  liste: readonly T[],
): T[] =>
  [...liste].sort(
    (a, b) =>
      a.exercice.difficulte - b.exercice.difficulte || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );

/** The exercise after this one in the order of the list ; null after the last or for an id not in it. */
export function suivantDe<T extends { id: string; exercice: Pick<Exercice, 'difficulte'> }>(
  liste: readonly T[],
  id: string,
): T | null {
  const ordre = dansLOrdre(liste);
  const i = ordre.findIndex((x) => x.id === id);
  return i < 0 ? null : (ordre[i + 1] ?? null);
}

/**
 * The server's own judgment of his choices: one per step, each an option of its step ; the note of his process, or
 * null when the choices do not fit the exercise. Never a verdict sent by the browser.
 */
export function rejuger(ex: Exercice, choix: readonly number[]): NoteProcessus | null {
  try {
    return noteDuProcessus(ex, choix);
  } catch {
    return null;
  }
}
