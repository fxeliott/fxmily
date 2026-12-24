import 'server-only';

import { db } from '@/lib/db';

import { clampLimit, displayNameOf } from './reflections-service';

/**
 * What members write in the formation, for the owner to read (A9, product decision: the owner reads them now, an AI
 * later). The privacy policy says it (section 9): the owner may also read them to support the member, and no other
 * member sees them. Until this view nothing showed them to him.
 *
 * Same trust boundary as `reflections-service.ts`: the caller is an authenticated admin, checked by the route.
 * READ-ONLY. No answer of an AI is read: none exists. Nothing is marked, sorted or flagged by what a text says (product
 * decision: a message of distress follows the ordinary circuit). The text never
 * reaches the audit log, an e-mail or a notification.
 */
export interface AdminFormationAnswer {
  id: string;
  memberId: string;
  memberDisplayName: string;
  questionKey: string;
  /** avant | carte | apres | lettre | seance | lien: a list that only grows (never `si-alors`, left out below). */
  moment: string;
  questionText: string;
  answerText: string;
  createdAt: string; // ISO
}

export interface AdminFormationAnswersPage {
  items: AdminFormationAnswer[];
  nextCursor: string | null;
}

/**
 * Every member, newest first (`createdAt`, then `id` so the cursor is a total order). The one-touch pre-question of a
 * card (`pre`) is left out: its text is the option he touched, written by the server, not his words. So is his
 * sentence « si... alors » (product decision: it stays his ; nobody reads it here). So are the rows
 * of a deleted account, kept until the purge thirty days later: every other admin view leaves that account out, and
 * reading « pour t'accompagner » has no object for a member who left.
 */
// ponytail: no index on createdAt alone (the model's index starts with userId) ; add one when the members are hundreds.
export async function listFormationAnswersForAdmin(
  options: { limit?: number; cursor?: string | undefined } = {},
): Promise<AdminFormationAnswersPage> {
  const limit = clampLimit(options.limit);
  const rows = await db.formationFreeAnswer.findMany({
    where: { moment: { notIn: ['pre', 'si-alors'] }, user: { status: { not: 'deleted' } } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    ...(options.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
    select: {
      id: true,
      userId: true,
      questionKey: true,
      moment: true,
      questionText: true,
      answerText: true,
      createdAt: true,
      user: { select: { firstName: true, lastName: true, email: true } },
    },
  });
  const pageRows = rows.slice(0, limit);
  return {
    items: pageRows.map((row) => ({
      id: row.id,
      memberId: row.userId,
      memberDisplayName: displayNameOf(row.user),
      questionKey: row.questionKey,
      moment: row.moment,
      questionText: row.questionText,
      answerText: row.answerText,
      createdAt: row.createdAt.toISOString(),
    })),
    nextCursor: rows.length > limit ? (pageRows[pageRows.length - 1]?.id ?? null) : null,
  };
}
