'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';

import {
  commencerFormationAction,
  refuserAdaptationAction,
} from '@/app/(pedagogie)/formation/actions';
import { accesFormation } from '@/lib/pedagogie/acces-formation';
import { CLE_ENTREE } from '@/lib/pedagogie/evenements';
import { versionDesMots } from '@/lib/pedagogie/mots-du-suivi';

/**
 * What each button of the screen is bound to at render: its choice, the two keys the server minted and the version of
 * the words it shows (absent on a screen rendered before it was sent).
 */
const Liaison = z.strictObject({
  choix: z.enum(['accepter', 'refuser']),
  cleChoix: z.uuid(),
  cleEntree: z.uuid(),
  mots: z.string().optional(),
});

/**
 * « Accepter et commencer » and « Refuser et commencer » (the tracking is off until he accepts
 * it, and refusing is as simple as accepting). First his choice, by the one path of every choice of the tracking
 * (`refuserAdaptationAction`, its event `preference_modifiee` of field `refusSuivi`, then `changerPreference`), then
 * exactly what « Commencer » does (`commencerFormationAction`, the one writer of the entry), then the formation, where
 * « Commencer » leads. Its keys come from the render, so a second touch of the same page writes nothing more. Behind
 * `accesFormation()`. Whether he has already chosen is judged by `changerPreference` under the lock of his tracking,
 * in the transaction of the write (`premierChoix`), so two tabs touched together never write two contrary choices out
 * of order. Already chosen (a page left open, a second tab, the back button): a refusal is written all the same, since
 * withdrawing consent must be as easy as giving it (GDPR, article 7(3)) ; a stale acceptance is not ; the entry is not
 * replayed. A failed write says its name only, and he does not enter.
 * A screen rendered before its words changed still reaches this action after an update: an acceptance from it would be
 * kept under words he never read, so it writes nothing and shows him the screen again ; a refusal passes.
 */
export async function choisirSuiviAction(liaison: unknown): Promise<void> {
  await accesFormation();
  const p = Liaison.safeParse(liaison);
  if (!p.success) throw new Error('formation.avant-de-commencer');
  if (p.data.choix === 'accepter' && p.data.mots !== versionDesMots(true))
    redirect('/formation/avant-de-commencer');
  const occurredAt = new Date().toISOString();
  const choisi = await refuserAdaptationAction({
    evenement: {
      kind: 'preference_modifiee',
      eventKey: p.data.cleChoix,
      occurredAt,
      payload: { champ: 'refusSuivi', valeur: p.data.choix === 'refuser' },
    },
    premierChoix: true,
  });
  if (!choisi.ok) throw new Error('formation.avant-de-commencer');
  if (choisi.dejaChoisi) redirect('/formation');
  const entre = await commencerFormationAction({
    evenement: {
      kind: 'unite_deverrouillee',
      eventKey: p.data.cleEntree,
      occurredAt,
      unitKey: CLE_ENTREE,
      payload: { source: 'premiere-visite' },
    },
  });
  if (!entre.ok) throw new Error('formation.avant-de-commencer');
  redirect('/formation');
}
