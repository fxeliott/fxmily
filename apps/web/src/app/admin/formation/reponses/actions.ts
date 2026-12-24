'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { auth } from '@/auth';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import { repondre, REPONSE_MAX } from '@/lib/pedagogie/reponse-eliott';
import { safeFreeText } from '@/lib/text/safe';

/**
 * The owner answers one text of a member, or corrects his answer (reponse-eliott.ts). The role and the status are read
 * again here, as every admin action: the page does not guard it. Which member it is comes from the answer, never from
 * the form. The row itself is signed and dated, and never changed: it is its own journal.
 */
export type EtatRepondre =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly error: 'refuse' | 'vide' | 'trop-long' | 'absente' | 'inconnue';
    };

const Envoi = z.object({
  id: z.string().regex(/^[a-z0-9]{20,40}$/i),
  cle: z.uuid(),
  texte: z.string().max(REPONSE_MAX * 4),
});

export async function repondreAction(
  _avant: EtatRepondre | null,
  formData: FormData,
): Promise<EtatRepondre> {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== 'admin' || session.user.status !== 'active')
    return { ok: false, error: 'refuse' };
  const p = Envoi.safeParse({
    id: formData.get('id'),
    cle: formData.get('cle'),
    texte: formData.get('texte'),
  });
  if (!p.success) return { ok: false, error: 'inconnue' };
  // A form posts its line breaks as CR LF: kept as written, one character each.
  const texte = safeFreeText(p.data.texte.replace(/\r\n/g, '\n'));
  if (!texte) return { ok: false, error: 'vide' };
  if (texte.length > REPONSE_MAX) return { ok: false, error: 'trop-long' };
  try {
    const rendu = await repondre({
      auteurId: session.user.id,
      freeAnswerId: p.data.id,
      cle: p.data.cle,
      texte,
    });
    if (rendu === 'absente') return { ok: false, error: 'absente' };
  } catch (err) {
    rapporterErreur('formation.reponse-eliott.repondre', err);
    return { ok: false, error: 'inconnue' };
  }
  revalidatePath('/admin/formation/reponses');
  return { ok: true };
}
