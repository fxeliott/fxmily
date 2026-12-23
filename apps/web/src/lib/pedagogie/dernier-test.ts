import 'server-only';

import { db } from '@/lib/db';

import type { ModuleId } from './parcours';
import { serieRetenue } from './epreuve/suivi';
import { PREFIXE_REVISION } from './revisions';

/**
 * The series of his LAST notion test of this module: the most recent attempt on an item of its bank names it. Null
 * when he never tried. Read once here by the corrections of the end page (`correctionsDuDernierTest`) and by the
 * before / after block (`lireAvantApres`): a copy of the query would drift. The series of an exam under way is not one yet:
 * its corrections come after the last act (`serieRetenue`).
 */
export async function derniereSerieDuTest(
  userId: string,
  module: ModuleId,
  itemIds: readonly string[],
): Promise<string | null> {
  const retenue = await serieRetenue(userId, module);
  const derniere = await db.learningQuizAttempt.findFirst({
    where: {
      userId,
      itemId: { in: [...itemIds] },
      // A series of another module on the same item id is not his test of this module.
      notionId: { startsWith: `${module}.` },
      // CONTROLE-ECRIRE, existing defect: a review series that serves an item of the test is never « the test ».
      NOT: { seriesId: { startsWith: PREFIXE_REVISION } },
      ...(retenue === null ? {} : { seriesId: { not: retenue } }),
    },
    orderBy: { answeredAt: 'desc' },
    select: { seriesId: true },
  });
  return derniere?.seriesId ?? null;
}
