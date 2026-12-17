import 'server-only';

import { db } from '@/lib/db';

import type { ModuleId } from './parcours';
import { PREFIXE_REVISION } from './revisions';

/**
 * The series of his LAST notion test of this module: the most recent attempt on an item of its bank names it. Null
 * when he never tried. Read once here by the corrections of the end page (`correctionsDuDernierTest`) and by the
 * before / after block (`lireAvantApres`): a copy of the query would drift.
 */
export async function derniereSerieDuTest(
  userId: string,
  module: ModuleId,
  itemIds: readonly string[],
): Promise<string | null> {
  const derniere = await db.learningQuizAttempt.findFirst({
    where: {
      userId,
      itemId: { in: [...itemIds] },
      // A series of another module on the same item id is not his test of this module.
      notionId: { startsWith: `${module}.` },
      // CONTROLE-ECRIRE, existing defect: a review series that serves an item of the test is never « the test ».
      NOT: { seriesId: { startsWith: PREFIXE_REVISION } },
    },
    orderBy: { answeredAt: 'desc' },
    select: { seriesId: true },
  });
  return derniere?.seriesId ?? null;
}
