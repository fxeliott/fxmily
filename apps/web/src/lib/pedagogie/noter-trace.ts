import 'server-only';

import { z } from 'zod';

import type { Prisma } from '@/generated/prisma/client';
import { db } from '@/lib/db';
import { appareilDeLaRequete } from '@/lib/pedagogie/appareil-requete';
import { empreinteVideo } from '@/lib/pedagogie/empreinte';
import { cleRevision, videoDeCle } from '@/lib/pedagogie/evenements';
import { faitsDuMembre } from '@/lib/pedagogie/faits';
import { formeAnnoncee } from '@/lib/pedagogie/mots-du-suivi';
import { moduleParcours } from '@/lib/pedagogie/parcours';
import {
  enForme1,
  formeDe,
  SUIVI_REFUSE_PAR_DEFAUT,
  TraceSchema,
  type Trace,
} from '@/lib/pedagogie/traces';
import {
  depuisUnJour,
  etapeFermeeDans,
  lireCarte,
  LIGNES_PAR_JOUR,
  moduleDe,
  signalerPlafondUneFois,
} from '@/lib/pedagogie/unite-ouverte';

/**
 * The one writer of the traces of reading: how a card was read, how a video was watched, one row per slice.
 * Never in a 'use server' file: it takes a member's id, and every export of such a file is an action any page can
 * call. Its one caller is the route `POST /formation/geste`, with the id of its own access decision (the access rule
 * is not read again here: one read less per send). It writes nothing in the journal `learning_events`, opens no
 * step, changes no state: a trace is a measure, never a proof.
 */

/** The six answers of the writer ; the route turns them into 204, 400 or 404. */
export type MotTrace =
  | 'ecrite'
  | 'deja-ecrite'
  | 'suivi-refuse'
  | 'plafond'
  | 'invalide'
  | 'unite-fermee';

/** The cap bit: reported by this name alone (`rapporterErreur`), never the member nor his unit. */
class PlafondDeTracesError extends Error {
  override name = 'PlafondDeTracesError';
}

/**
 * The unit of a trace, open to this member, with what the server writes of it: the hash and the notions of the card
 * served (the browser never states them ; every notion of the card), or, for a video, its fingerprint
 * (`empreinteVideo`: its id and its duration in the path, never the duration the browser reports) and its ranges
 * bounded to that duration plus one second (a player that reports past the end is cut there ; a range wholly past it
 * is dropped). Null when the unit is unknown to the path or closed to him: a card as `jouerExerciceAction` judges it ;
 * a video by the number of its key (`videoDeCle`, never its rank) and its module published and open ; the screen of a
 * test by its step open, the one of a review by its module open (neither has a hash nor a notion of its own).
 */
async function uniteOuverte(
  userId: string,
  trace: Trace,
): Promise<{
  readonly contentHash: string | null;
  readonly payload: Prisma.InputJsonObject;
  readonly notions: readonly string[] | null;
} | null> {
  const idModule = moduleDe(trace.unitKey);
  if (!idModule) return null;
  if (trace.kind === 'carte') {
    const { carte, ouverte } = await lireCarte(userId, idModule, trace.unitKey);
    if (!carte || !ouverte) return null;
    return { contentHash: carte.hash, payload: trace.mesure, notions: carte.lecon.notions };
  }
  if (trace.kind === 'ecran') {
    const etape = trace.unitKey === cleRevision(idModule) ? 'debut-du-module' : 'test-de-notion';
    if (etapeFermeeDans(await faitsDuMembre(userId), idModule, etape)) return null;
    return { contentHash: null, payload: trace.mesure, notions: null };
  }
  const video = videoDeCle(idModule, moduleParcours(idModule).videos, trace.unitKey);
  if (!video) return null;
  if (etapeFermeeDans(await faitsDuMembre(userId), idModule, 'debut-du-module')) return null;
  const borne = video.dureeSec + 1;
  const plages = trace.mesure.plages.flatMap(([debut, fin]) =>
    debut > borne ? [] : [[debut, Math.min(fin, borne)]],
  );
  return {
    contentHash: empreinteVideo(video.vimeoId, video.dureeSec),
    payload: { ...trace.mesure, plages },
    notions: null,
  };
}

/**
 * The member's lock between a trace and his refusal of the follow-up, taken FIRST by both transactions (this writer
 * and the action of the refusal). At PostgreSQL's default isolation (read committed) a plain read blocks nothing: the
 * trace reads « not refused », the refusal updates the preference, erases the traces and commits, then the trace
 * inserts and survives the erasure. With this lock one transaction waits for the other: trace first, the refusal
 * erases it ; refusal first, the trace reads « refused » and writes nothing. Released at commit or rollback. The
 * member is a bound parameter, never spliced into the text ; two members sharing a hash only wait for each other.
 * `$executeRaw` and not `$queryRaw`: the lock returns `void`, a column the query reader does not decode.
 */
export async function verrouillerSuivi(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('suivi:' || ${userId}::text))`;
}

/** His acceptance, as the event of his choice keeps it (`preference_modifiee`, field `refusSuivi`): the words he read. */
const Acceptation = z.object({ valeur: z.literal(false), mots: z.string() });

/**
 * The form of the traces the words he accepted announce: read in the last choice he made of the tracking. No choice, a
 * refusal or an event without its words: the first form, never more than what he read. An old consent never covers a
 * new measure. Read with the base (a screen that would measure), or inside the transaction of a write, under his lock.
 */
export async function formeAcceptee(
  userId: string,
  client: Prisma.TransactionClient = db,
): Promise<1 | 2> {
  const choix = await client.learningEvent.findFirst({
    where: {
      userId,
      kind: 'preference_modifiee',
      payload: { path: ['champ'], equals: 'refusSuivi' },
    },
    orderBy: { recordedAt: 'desc' },
    select: { payload: true },
  });
  const lue = Acceptation.safeParse(choix?.payload);
  return lue.success ? formeAnnoncee(lue.data.mots) : 1;
}

/**
 * Writes one trace for this member, guards in this order: the contract of the trace (`TraceSchema`, strict) ; the
 * unit known and open to him ; the cap of a day per unit ; then, in ONE transaction that first takes his lock
 * (`verrouillerSuivi`), his refusal of the follow-up read, the form his words announce (`formeAcceptee`, for a trace of
 * form 2 only) and the insert, so that a trace in flight while he refuses is never written after his refusal. Under
 * older words, a card and a video are written in form 1, without the new fields, and the screen of a test or of a
 * review is not written at all (`suivi-refuse`: he never accepted it). A resent trace key writes nothing: the unique
 * index of the base says so, never a read before. A failure of the base is thrown to the route, which reports it.
 */
export async function noterTrace(userId: string, corps: unknown): Promise<MotTrace> {
  const p = TraceSchema.safeParse(corps);
  if (!p.success) return 'invalide';
  const trace = p.data;
  const unite = await uniteOuverte(userId, trace);
  if (!unite) return 'unite-fermee';
  const appareil = await appareilDeLaRequete();
  const deja = await db.learningTrace.count({
    where: { userId, unitKey: trace.unitKey, recordedAt: { gte: depuisUnJour() } },
  });
  // ponytail: the cap of the gestures, as it is ; counted then written without a lock: sends made together can
  // pass it by a few rows, which loses nothing. Past it the trace is dropped, the screen is told nothing (it could
  // do nothing), and the cap is reported once per unit and per day by this process.
  if (deja >= LIGNES_PAR_JOUR) {
    signalerPlafondUneFois('formation.traces', userId, trace.unitKey, new PlafondDeTracesError());
    return 'plafond';
  }
  return db.$transaction(async (tx): Promise<MotTrace> => {
    await verrouillerSuivi(tx, userId);
    const preference = await tx.formationPreference.findUnique({
      where: { userId },
      select: { suiviRefuse: true },
    });
    if (preference?.suiviRefuse ?? SUIVI_REFUSE_PAR_DEFAUT) return 'suivi-refuse';
    const forme = formeDe(trace) === 1 ? 1 : await formeAcceptee(userId, tx);
    if (trace.kind === 'ecran' && forme === 1) return 'suivi-refuse';
    const { count } = await tx.learningTrace.createMany({
      data: [
        {
          userId,
          traceKey: trace.traceKey,
          kind: trace.kind,
          unitKey: trace.unitKey,
          visite: trace.visite,
          payload: forme === 1 ? enForme1(unite.payload) : unite.payload,
          // Form 1 is the default of the base: only a later form writes its number.
          ...(forme === 1 ? {} : { schemaVersion: forme }),
          contentHash: unite.contentHash,
          ...(unite.notions ? { notions: [...unite.notions] } : {}),
          ...appareil,
          occurredAt: new Date(trace.occurredAt),
        },
      ],
      skipDuplicates: true,
    });
    return count === 0 ? 'deja-ecrite' : 'ecrite';
  });
}
