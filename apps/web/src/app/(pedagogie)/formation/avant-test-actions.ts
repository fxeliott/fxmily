'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { db } from '@/lib/db';
import { accesFormation } from '@/lib/pedagogie/acces-formation';
import { cleAvantTest, empreinteDAvant, lireAvantTest } from '@/lib/pedagogie/avant-test';
import { itemsDeLAvantTest } from '@/lib/pedagogie/banques';
import { lireOuEnEst, ouEnEst } from '@/lib/pedagogie/faits';
import { MODULES, type ModuleId } from '@/lib/pedagogie/parcours';
import { enonceStockable } from '@/lib/pedagogie/question-libre';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import { etapesDuModule } from '@/lib/pedagogie/vue-parcours';
import { safeFreeText } from '@/lib/text/safe';

/**
 * The before-test of a module (avant-test.ts): one choice per question, before the video, for nothing. Kept as a
 * pre-question (`formation_free_answers`, moment `pre`): the text of the option touched, read in the item served, and
 * the statement he saw ; never whether it is right, a certitude, an hour of display, an attempt, an event or a gain.
 * Its own file: nothing here reaches the writers of the test (`actions.ts`).
 */

export type ResultatAvantTest =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly error:
        | 'invalid_input'
        | 'unknown_item'
        | 'content_changed'
        | 'step_closed'
        | 'already_answered'
        | 'unknown';
    };

const AvantTestInput = z.strictObject({
  module: z.string().max(64),
  itemId: z.string().min(1).max(96),
  enonceVu: z.string().regex(/^[0-9a-f]{64}$/),
  choix: z.number().int().min(0),
});

/**
 * The gate first (`accesFormation`), then the input, the item among those of the before-test, the statement he saw, the
 * video step still open (done, a choice would no longer be « before »), the option. One row, `skipDuplicates` on its
 * unique index `[userId, questionKey, moment]`: a second choice on the same question is `already_answered`, the first
 * holds.
 */
export async function deposerAvantTestAction(input: unknown): Promise<ResultatAvantTest> {
  const { userId } = await accesFormation();
  const p = AvantTestInput.safeParse(input);
  if (!p.success || !(MODULES as readonly string[]).includes(p.data.module))
    return { ok: false, error: 'invalid_input' };
  const moduleId = p.data.module as ModuleId;
  try {
    const lus = await lireAvantTest(moduleId);
    // The page asks no before-test when one of its questions cannot stand without its image (`itemsDeLAvantTest`):
    // the action refuses the same, so a hand-made request keeps nothing the page would not have asked.
    const montres = await itemsDeLAvantTest(moduleId, userId, lus);
    const item = montres.length === 0 ? undefined : lus.find((i) => i.id === p.data.itemId);
    if (!item) return { ok: false, error: 'unknown_item' };
    const question = enonceStockable(item.enonce);
    if (!question || empreinteDAvant(item.enonce) !== p.data.enonceVu)
      return { ok: false, error: 'content_changed' };
    const ou = ouEnEst(await lireOuEnEst(userId), new Date());
    if (!etapesDuModule(moduleId, ou).some((e) => e.type === 'video' && e.etat === 'ouverte'))
      return { ok: false, error: 'step_closed' };
    const option = item.options[p.data.choix];
    const texte = option === undefined ? null : safeFreeText(option);
    if (!texte) return { ok: false, error: 'invalid_input' };
    const { count } = await db.formationFreeAnswer.createMany({
      data: [
        {
          userId,
          questionKey: cleAvantTest(moduleId, item.id),
          moment: 'pre',
          questionText: question,
          answerText: texte,
        },
      ],
      skipDuplicates: true,
    });
    if (count === 0) return { ok: false, error: 'already_answered' };
  } catch (err) {
    rapporterErreur('formation.avant-test', err);
    return { ok: false, error: 'unknown' };
  }
  revalidatePath('/formation', 'layout');
  return { ok: true };
}
