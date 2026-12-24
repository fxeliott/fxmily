'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { accesFormation } from '@/lib/pedagogie/acces-formation';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import { demanderAEliott, marquerLue } from '@/lib/pedagogie/reponse-eliott';

/**
 * The two gestures of a member on the owner's answers (reponse-eliott.ts): ask him to answer a text, and « this answer
 * was shown to me ». The gate first ; the member is the one of the session, never received. Nothing leaves the app: no
 * e-mail, no notification.
 */

/** Compared with the key of his own stored answers, never used otherwise: an unknown one finds nothing. */
const Demande = z.strictObject({ questionKey: z.string().min(1).max(96) });
const Lecture = z.strictObject({
  reponseId: z.string().regex(/^[a-z0-9]{20,40}$/i),
  rafraichir: z.boolean(),
});

export async function demanderAEliottAction(input: unknown): Promise<{ readonly ok: boolean }> {
  const { userId } = await accesFormation();
  const p = Demande.safeParse(input);
  if (!p.success) return { ok: false };
  try {
    if ((await demanderAEliott(userId, p.data.questionKey)) === 'absente') return { ok: false };
  } catch (err) {
    rapporterErreur('formation.reponse-eliott.demande', err);
    return { ok: false };
  }
  revalidatePath('/formation', 'layout');
  return { ok: true };
}

/** `rafraichir`: false while he reads it on the home, or the text would leave from under his eyes. */
export async function marquerLueAction(input: unknown): Promise<void> {
  const { userId } = await accesFormation();
  const p = Lecture.safeParse(input);
  if (!p.success) return;
  try {
    await marquerLue(userId, p.data.reponseId);
  } catch (err) {
    // Never in his way: the answer simply shows as new on his next visit.
    rapporterErreur('formation.reponse-eliott.lue', err);
    return;
  }
  if (p.data.rafraichir) revalidatePath('/formation', 'layout');
}
