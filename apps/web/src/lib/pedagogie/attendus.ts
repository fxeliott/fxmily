import 'server-only';

import { z } from 'zod';

import { db } from '@/lib/db';

import { empreinteEnonce } from './empreinte';
import { enonceStockable } from './question-libre';

/**
 * The private expectations of one free question (suite v3, L1b step 9 ; L1B-DECISION Q5 ; REGLES §8
 * ter, Questions libres): the grid phase 12 judges a member's answer with, criterion by criterion.
 *
 * contrat : `scripts/pedagogie/schemas/attendus.schema.json` (closed: two to four criteria `c1` to
 * `c4`, an observable descriptor per state, a minute `vimeo:<id> hh:mm:ss` null in a module without
 * video ; the typical error, tied to the criterion it fails ; `enonceSha256`) and the loader
 * (`chargeur.mjs`, family `attendus`, key `<module>.<id>`, the key of the question), which refuses
 * what the schema subset cannot say: the counts, a criterion twice, the error's criterion, the minutes.
 *
 * Never projected to a member, who would read the correction before answering: no file under `app/`
 * or `components/` imports this module in 06, no file of `src/` but this one names the family
 * (`attendus.test.ts` sweeps both), and the one projection below carries a criterion and its minute.
 */
const Texte = z.string().min(1);
const Id = z.enum(['c1', 'c2', 'c3', 'c4']);
const CritereSchema = z.object({
  id: Id,
  idee: Texte,
  etats: z.object({ present: Texte, partiel: Texte.optional(), absent: Texte }),
  pointeur: z.string().nullable(),
});
const AttendusSchema = z.object({
  enonceSha256: z.string().regex(/^[0-9a-f]{64}$/),
  criteres: z.array(CritereSchema).min(2).max(4),
  erreurTypique: z.object({ critere: Id, descripteur: Texte }),
});

/** The expectations of one question, whole: server side only, for the judge of phase 12. */
export type Attendus = z.infer<typeof AttendusSchema>;
/** What a read finds: the expectations with the row's hash and `kbVersion`, or why there is none. */
export type LectureAttendus =
  | {
      readonly etat: 'ok';
      readonly attendus: Attendus;
      readonly hash: string;
      readonly kbVersion: string;
    }
  | { readonly etat: 'absent' }
  | { readonly etat: 'content_changed' };

/**
 * The `enonceSha256` the expectations of a question carry for the statement its card serves: the
 * fingerprint of that statement AS THE ACTION STORES IT (`enonceStockable`), never of the raw text
 * (K5 n.110: a space at its end and the two differ) ; null for a statement the action refuses. The
 * concordance of each card with its expectations is checked on it (step 9, then step 11).
 */
export function empreinteAttendue(enonceDeLaCarte: string): string | null {
  const range = enonceStockable(enonceDeLaCarte);
  return range === null ? null : empreinteEnonce(range);
}

/**
 * The expectations of the question `questionKey` for the statement stored with an answer
 * (`FormationFreeAnswer.questionText`, already as `enonceStockable` made it, never re-cleaned here):
 * `ok` when its fingerprint equals `enonceSha256`, with the hash and `kbVersion` phase 12 stores
 * beside its judgment ; `content_changed` when the statement is not the one they were written for
 * (no judgment alone) ; `absent` for a row missing, retired or malformed.
 */
export async function lireAttendus(
  questionKey: string,
  questionText: string,
): Promise<LectureAttendus> {
  const row = await db.formationContenu.findUnique({
    where: { family_contentKey: { family: 'attendus', contentKey: questionKey } },
    select: { body: true, hash: true, kbVersion: true, retiredAt: true },
  });
  const doc = row && row.retiredAt === null ? AttendusSchema.safeParse(row.body) : null;
  if (!row || !doc?.success) return { etat: 'absent' };
  if (empreinteEnonce(questionText) !== doc.data.enonceSha256) return { etat: 'content_changed' };
  return { etat: 'ok', attendus: doc.data, hash: row.hash, kbVersion: row.kbVersion };
}

/** What a member may see of the expectations once judged: a criterion and its minute. */
export type MinuteServie = { readonly critere: string; readonly pointeur: string | null };

/**
 * The one projection: each criterion's id and minute, named one by one, never a spread of the stored
 * criterion, whose idea and descriptors are the correction. The channel that guides without
 * revealing (W6, point 5) ; no caller in 06.
 */
export const minutesDesCriteres = (a: Attendus): readonly MinuteServie[] =>
  a.criteres.map((c) => ({ critere: c.id, pointeur: c.pointeur }));
