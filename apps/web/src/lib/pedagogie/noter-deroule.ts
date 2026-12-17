import 'server-only';

import { createHash } from 'node:crypto';

import type { Prisma } from '@/generated/prisma/client';
import { db } from '@/lib/db';
import { appareilDeLaRequete } from '@/lib/pedagogie/appareil-requete';
import type { DerouleChoix, DerouleEcrit } from '@/lib/pedagogie/deroule';
import { verrouillerSuivi } from '@/lib/pedagogie/noter-trace';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import { SUIVI_REFUSE_PAR_DEFAUT } from '@/lib/pedagogie/traces';
import {
  depuisUnJour,
  LIGNES_PAR_JOUR,
  signalerPlafondUneFois,
} from '@/lib/pedagogie/unite-ouverte';

/**
 * The one writer of how he answered: the deroule of an answer (times, pauses, erasures,
 * changes of choice ; never a word, never the option given up) is a fine measure of how he answers, so it needs his
 * consent, the same as the reading of his cards and videos. It is never kept in the row of
 * the answer any more: once that row is kept, the action hands the deroule here, and it becomes one row of
 * `learning_traces` of kind `reponse`, which the withdrawal of his consent erases with his other traces
 * (`changer-preference.ts`, every kind) and which his export carries (`export.ts`, every kind).
 *
 * Never in a 'use server' file: it takes a member's id. Its callers are the actions of the formation and of the
 * reviews, AFTER the answer is kept. It never throws: a failure of the base is reported by its name and answered
 * `panne`, so a follow-up that fails never refuses an answer.
 */

/** The answers of the writer ; no caller acts on them (the answer is already kept), its tests read them. */
export type MotDeroule = 'ecrit' | 'deja-ecrit' | 'suivi-refuse' | 'aucun' | 'panne';

/** One answer kept, and how he gave it. */
export interface DerouleDeReponse {
  /** What names the row of the answer: its attempt key, or `<question>|<moment>` for a written one (one per pair). */
  readonly reponse: string;
  /** The question answered: the unit of the trace and of its cap of a day. */
  readonly question: string;
  /** The series of the answer (test, video question, review) ; absent for a written answer. */
  readonly serie?: string;
  /** The fingerprint of the question served, when the action has it. */
  readonly contentHash?: string;
  /**
   * The notion of the question, read by the action in the item it judged, never received ;
   * absent for a written answer, whose question names no notion.
   */
  readonly notion?: string;
  readonly deroule: DerouleChoix | DerouleEcrit;
}

/** The cap bit: reported by this name alone (`rapporterErreur`), never the member nor his question. */
class PlafondDeDerouleError extends Error {
  override name = 'PlafondDeDerouleError';
}

/** The width of the key columns of `learning_traces` (schema.prisma, `@db.VarChar(64)`). */
const LARGEUR = 64;
/** The width of a notion id, the one of `learning_quiz_attempts.notion_id`: a notion wider is left out, never an error. */
const LARGEUR_NOTION = 128;

/**
 * The trace key of the deroule of one answer: drawn from what names the answer, so a resent answer writes nothing
 * more (the unique index of the base says so), and prefixed so that it never meets a key the browser drew for a card
 * or a video. 8 + 48 characters, inside the column.
 */
export function cleDuDeroule(reponse: string): string {
  return `reponse:${createHash('sha256').update(reponse).digest('hex').slice(0, 48)}`;
}

/**
 * Writes the deroules of these answers for this member, in ONE transaction that first takes his lock
 * (`verrouillerSuivi`, the lock of `noterTrace` and of his refusal) and only then reads his consent: a deroule in
 * flight while he withdraws it in another tab is either erased by the withdrawal or reads it and writes nothing.
 * Never consented (no choice yet) is a refusal (`SUIVI_REFUSE_PAR_DEFAUT`). The cap of a day is counted per question
 * (never per card nor per member) ; a question or a series wider than the columns is left out, never an error.
 */
export async function noterDeroules(
  userId: string,
  entrees: readonly DerouleDeReponse[],
): Promise<MotDeroule> {
  try {
    const appareil = await appareilDeLaRequete();
    return await db.$transaction(async (tx): Promise<MotDeroule> => {
      await verrouillerSuivi(tx, userId);
      const preference = await tx.formationPreference.findUnique({
        where: { userId },
        select: { suiviRefuse: true },
      });
      if (preference?.suiviRefuse ?? SUIVI_REFUSE_PAR_DEFAUT) return 'suivi-refuse';
      const depuis = depuisUnJour();
      const tenables = entrees.filter(
        (e) => e.question.length <= LARGEUR && (e.serie ?? '').length <= LARGEUR,
      );
      const dejas = await Promise.all(
        tenables.map((e) =>
          tx.learningTrace.count({
            where: { userId, kind: 'reponse', unitKey: e.question, recordedAt: { gte: depuis } },
          }),
        ),
      );
      const maintenant = new Date();
      const data: Prisma.LearningTraceCreateManyInput[] = [];
      for (const [i, e] of tenables.entries()) {
        if ((dejas[i] ?? 0) >= LIGNES_PAR_JOUR) {
          signalerPlafondUneFois(
            'formation.deroule',
            userId,
            e.question,
            new PlafondDeDerouleError(),
          );
          continue;
        }
        const traceKey = cleDuDeroule(e.reponse);
        data.push({
          userId,
          traceKey,
          kind: 'reponse',
          unitKey: e.question,
          visite: e.serie ?? traceKey,
          payload: e.deroule,
          contentHash: e.contentHash && e.contentHash.length <= LARGEUR ? e.contentHash : null,
          ...(e.notion && e.notion.length <= LARGEUR_NOTION ? { notions: [e.notion] } : {}),
          ...appareil,
          occurredAt: maintenant,
        });
      }
      if (data.length === 0) return 'aucun';
      const { count } = await tx.learningTrace.createMany({ data, skipDuplicates: true });
      return count === 0 ? 'deja-ecrit' : 'ecrit';
    });
  } catch (err) {
    rapporterErreur('formation.deroule', err);
    return 'panne';
  }
}
