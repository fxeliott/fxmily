'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { accesFormation } from '@/lib/pedagogie/acces-formation';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import { annulerRefus, noterRefus } from '@/lib/pedagogie/refus';
import { PAIRES, PORTES, type Porte } from '@/lib/pedagogie/refus-mots';

/**
 * The two gestures of « J'ai dit non » (refus.ts): note a refusal, take it back. The gate first ; the member is the one
 * of the session, never received ; a pair and a gate of the closed lists, and no text.
 */
const Note = z.strictObject({
  paire: z.enum(PAIRES),
  porte: z.enum(Object.keys(PORTES) as Porte[]),
});
const Annulation = Note.extend({ jour: z.iso.date() });

export async function noterRefusAction(
  input: unknown,
): Promise<{ readonly ok: true; readonly jour: string; readonly neuf: boolean } | { ok: false }> {
  const { userId } = await accesFormation();
  const p = Note.safeParse(input);
  if (!p.success) return { ok: false };
  try {
    const note = await noterRefus(userId, p.data);
    if (!note) return { ok: false };
    revalidatePath('/formation');
    return { ok: true, ...note };
  } catch (err) {
    rapporterErreur('formation.refus.noter', err);
    return { ok: false };
  }
}

export async function annulerRefusAction(input: unknown): Promise<{ readonly ok: boolean }> {
  const { userId } = await accesFormation();
  const p = Annulation.safeParse(input);
  if (!p.success) return { ok: false };
  try {
    if (!(await annulerRefus(userId, p.data))) return { ok: false };
    revalidatePath('/formation');
    return { ok: true };
  } catch (err) {
    rapporterErreur('formation.refus.annuler', err);
    return { ok: false };
  }
}
