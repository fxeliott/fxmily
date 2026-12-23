/**
 * The reads of « Tes maîtrises »: his stored gains and the modules he has answered in. Read only: a gain is written by
 * `rangerGains` after an action, never while a page renders. A failed read throws ; each caller decides what it shows.
 */
import { db } from '@/lib/db';

import type { GainGarde } from './maitrises-vue';

/** His stored gains, oldest first. */
export async function lireGains(userId: string): Promise<readonly GainGarde[]> {
  return db.formationGain.findMany({
    where: { userId },
    select: { cle: true, gagneLe: true },
    orderBy: [{ gagneLe: 'asc' }, { cle: 'asc' }],
  });
}

/** When he won one gain, by its key ; null, not won yet. */
export async function gagneLe(userId: string, cle: string): Promise<Date | null> {
  const garde = await db.formationGain.findFirst({
    where: { userId, cle },
    select: { gagneLe: true },
  });
  return garde?.gagneLe ?? null;
}

/** The modules where he answered at least one question (a test or a review): the first part of each notion. */
export async function lireModulesTravailles(userId: string): Promise<ReadonlySet<string>> {
  const lignes = await db.learningQuizAttempt.findMany({
    where: { userId },
    select: { notionId: true },
    distinct: ['notionId'],
  });
  return new Set(lignes.map((l) => l.notionId.split('.')[0]!));
}
