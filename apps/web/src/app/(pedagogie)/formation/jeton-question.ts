'use server';

import { z } from 'zod';

/** What a screen sends: the item of the question it shows, nothing else. */
const QuestionMontree = z.strictObject({ itemId: z.string().min(1).max(128) });

/**
 * The display token of a question after a video, signed when the gate SHOWS that
 * question (after « J'ai déjà vu cette vidéo », and for each next question), never when the page is rendered, before he
 * watches. Writes nothing, reads nothing of his. The member is the one of the session and the target is this item's
 * (`CIBLES.visionnage`), so the token never dates another question nor another member's answer. An input it does not
 * read, or a signature that fails (`jetonOuRien`), gives no token (null): the answer is then kept without an hour, never
 * refused. Limit, to say in the contract: the moment of the request comes from the browser (a forged page can shorten its
 * own time), like the deroule.
 *
 * The session and the signature are imported when the action runs: the gate imports this module, and a screen that
 * renders the gate (its tests, the end of the module, the reviews) never loads the session chain (`@/auth`, the base)
 * for an action it does not call.
 */
export async function jetonDeQuestionAction(input: unknown): Promise<string | null> {
  return jetonDe('visionnage', input);
}

/** The same for a review (`revision.tsx`), signed when it shows: at « Revoir », on the home as on its own page. */
export async function jetonDeRevisionAction(input: unknown): Promise<string | null> {
  return jetonDe('revision', input);
}

async function jetonDe(ecran: 'visionnage' | 'revision', input: unknown): Promise<string | null> {
  const { accesFormation } = await import('@/lib/pedagogie/acces-formation');
  const { userId } = await accesFormation();
  const p = QuestionMontree.safeParse(input);
  if (!p.success) return null;
  const { CIBLES, jetonOuRien } = await import('@/lib/pedagogie/jeton-affichage');
  return jetonOuRien(userId, CIBLES[ecran](p.data.itemId)) ?? null;
}
