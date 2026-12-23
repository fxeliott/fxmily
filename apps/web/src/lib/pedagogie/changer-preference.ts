import 'server-only';

import type { Prisma } from '@/generated/prisma/client';
import { db } from '@/lib/db';
import { formeAcceptee, verrouillerSuivi } from '@/lib/pedagogie/noter-trace';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import { SUIVI_REFUSE_PAR_DEFAUT, type Suivi } from '@/lib/pedagogie/traces';

/**
 * « Tes choix »: a member's two refusals, read and changed here only. His reviews (`adaptationRefused`: his
 * list of reviews is then empty) and the tracking of how he reads the cards and watches the videos (`suiviRefuse`).
 * Apart from the actions because a change takes the lock of the one writer of the traces, which no 'use server' file
 * may name (that writer is reached by its route only).
 */
export const CHAMPS_DE_CHOIX = ['revisions', 'suivi'] as const;
export type ChampDeChoix = (typeof CHAMPS_DE_CHOIX)[number];

/** His two choices as the pages show and follow them. */
export type Choix = { readonly revisionsArretees: boolean; readonly suiviRefuse: boolean };

/** One read of his row ; no row yet: his reviews on, the tracking at the default of traces.ts (off until he accepts). */
export async function lireChoix(userId: string): Promise<Choix> {
  const ligne = await db.formationPreference.findUnique({
    where: { userId },
    select: { adaptationRefused: true, suiviRefuse: true },
  });
  return {
    revisionsArretees: ligne?.adaptationRefused ?? false,
    suiviRefuse: ligne?.suiviRefuse ?? SUIVI_REFUSE_PAR_DEFAUT,
  };
}

/**
 * Whether he has ever chosen the tracking himself. Every choice of it, accepted or refused,
 * writes its event `preference_modifiee` of field `refusSuivi` first (`changerPreference`) ; his row alone cannot say
 * it: a change of his reviews creates it with the tracking at its default. Until then « Commencer » leads to the screen
 * « Avant de commencer », and « Tes choix » says the tracking was never accepted.
 * Read with the base, or inside the transaction of a change, under its lock (`changerPreference`, `premierChoix`).
 */
export async function suiviDejaChoisi(
  userId: string,
  client: Prisma.TransactionClient = db,
): Promise<boolean> {
  const choix = await client.learningEvent.findFirst({
    where: {
      userId,
      kind: 'preference_modifiee',
      payload: { path: ['champ'], equals: 'refusSuivi' },
    },
    select: { id: true },
  });
  return choix !== null;
}

/** What a screen may send of him, from his choices already read: a measure his words do not announce never leaves it. */
export async function suiviDe(userId: string, choix: Choix): Promise<Suivi> {
  return choix.suiviRefuse ? 0 : formeAcceptee(userId);
}

/**
 * Whether a screen measures him, and in which form (the card screen). A failed read measures nothing, reported by its
 * name: never a measure he may have refused, and the card stays.
 */
export async function suiviDuMembre(userId: string): Promise<Suivi> {
  try {
    return await suiviDe(userId, await lireChoix(userId));
  } catch (err) {
    rapporterErreur('formation.preference', err);
    return 0;
  }
}

/**
 * Whether the test of a module and a review measure him: born with form 2 of the traces, so only under words that
 * announce it (`formeAcceptee`). Under older words nothing is listened to, nothing is sent. Same failure as above.
 */
export async function ecranSuivi(userId: string): Promise<boolean> {
  return (await suiviDuMembre(userId)) === 2;
}

/**
 * One change of one choice, in ONE transaction. First the lock of his tracking, the one a trace in flight takes too:
 * at the default isolation a trace could read « not refused », then insert after his refusal erased the rest ; with
 * the lock they pass one after the other (a trace first is erased, a refusal first makes the trace write nothing).
 * Then its event and, its key new only, the state (its row created when missing) ;
 * a refused tracking erases HIS traces, his alone (a product decision:
 * refusing erases what was noted). Accepting again erases nothing and gives nothing back. A failure
 * of the base is thrown to the action, which reports it.
 * `premierChoix` (the screen « Avant de commencer » only): whether he has already chosen the tracking is read here,
 * under the same lock and in the same transaction, so two tabs touched together pass one after the other and the
 * second reads the first (read before the lock, both would write and the last one would win). Already chosen (a page
 * left open, a second tab, the back button), a stale acceptance writes nothing, and a refusal passes all the same:
 * withdrawing consent must be as easy as giving it (GDPR, article 7(3)). Returns whether he had already chosen.
 */
export async function changerPreference(
  userId: string,
  champ: ChampDeChoix,
  valeur: boolean,
  evenement: Prisma.LearningEventCreateManyInput,
  premierChoix = false,
): Promise<boolean> {
  const etat = champ === 'suivi' ? { suiviRefuse: valeur } : { adaptationRefused: valeur };
  return db.$transaction(async (tx) => {
    await verrouillerSuivi(tx, userId);
    const dejaChoisi = premierChoix && (await suiviDejaChoisi(userId, tx));
    if (dejaChoisi && !valeur) return true;
    // Its event first: a key already written (a page the browser kept, touched again after a later change) writes
    // nothing more, so his state never parts from his history (he accepted, then an old refusal came back).
    const { count } = await tx.learningEvent.createMany({
      data: [{ ...evenement, userId }],
      skipDuplicates: true,
    });
    if (count === 0) return dejaChoisi;
    await tx.formationPreference.upsert({
      where: { userId },
      create: { userId, ...etat },
      update: etat,
    });
    if (champ === 'suivi' && valeur) await tx.learningTrace.deleteMany({ where: { userId } });
    return dejaChoisi;
  });
}
