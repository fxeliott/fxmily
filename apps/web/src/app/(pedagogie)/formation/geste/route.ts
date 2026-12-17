import { lireAccesFormation } from '@/lib/pedagogie/acces-formation';
import { noterTrace, type MotTrace } from '@/lib/pedagogie/noter-trace';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';

import { jouerExerciceAction } from '../actions';

/**
 * POST /formation/geste : one gesture of an exercise of a card, or one trace of reading (a slice of a card read, of a
 * video watched), sent by the screen (nothing a member does is lost).
 *
 * Why a route beside the server action: Next plays the server actions of a page one at a time, so a gesture sent as
 * an action made the first candle of the twenty futures, and the answer of the card, wait for its write ; and a
 * request of that queue dies with the page (« Carte suivante » is a plain link, the whole page leaves). The screen
 * posts here with `fetch(..., { keepalive: true })`: the request waits for nothing and outlives the page.
 *
 * Order, and nothing before it: the one access rule of the formation, as every route (acces-formation.ts: 401
 * without the session of an active member, 404 while the formation is closed to him) ; the same origin only, as Next
 * checks its own actions (the Origin the browser states against the host it asked, the first one a chain of proxies
 * forwards: the session cookie alone would let another site post in a member's name) ; a body of one small event, a
 * longer one refused before it is parsed, and before it is read when its length is announced. Then it only opens the
 * door, by the shape of the body:
 * - `{ "trace": ... }` and nothing beside it: a trace, handed to its one writer (`noterTrace`, never in a 'use server'
 *   file) with the member of this access decision, which it does not read again. 204 when written, already written,
 *   refused by his choice or past the cap (the screen could do nothing of it), 400 when invalid, 404 when the unit is
 *   unknown or closed to him ; no body. A failure of the base is reported (scope and error, never the member) and
 *   answered 500.
 * - any other body, as it is: the event of an exercise, to `jouerExerciceAction`, whose contract, served card and
 *   guards are the gestures' (it reads the access rule again: one function, two doors). A page loaded before the
 *   traces existed sends this body unchanged, and loses nothing.
 * Every answer is `private, no-store`.
 *
 * What a member for whom the formation is closed can still see (as the images route):
 * that this address exists. Next answers the methods a route does not export by itself (405), where an unknown
 * address answers the app's 404. Nothing else: no content, no data of anyone.
 */

export const dynamic = 'force-dynamic';

/** An event of an exercise is a few hundred characters, a trace under a thousand ; nothing longer is read as one. */
const CORPS_MAX = 2048;
const PRIVE = { 'Cache-Control': 'private, no-store' } as const;
const refus = (status: number): Response => new Response(null, { status, headers: PRIVE });
const CODE_DU_MOT: Readonly<Record<MotTrace, number>> = {
  ecrite: 204,
  'deja-ecrite': 204,
  'suivi-refuse': 204,
  plafond: 204,
  invalide: 400,
  'unite-fermee': 404,
};

export async function POST(req: Request): Promise<Response> {
  const acces = await lireAccesFormation();
  if (acces.statut !== 'permis') return refus(acces.statut === 'sans-session' ? 401 : 404);
  const origine = req.headers.get('origin');
  const transmis = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const hote = transmis || req.headers.get('host');
  if (!origine || !hote || !URL.canParse(origine) || new URL(origine).host !== hote)
    return refus(403);
  if (Number(req.headers.get('content-length') ?? 0) > CORPS_MAX) return refus(413);
  const texte = await req.text();
  if (texte.length > CORPS_MAX) return refus(413);
  let corps: unknown;
  try {
    corps = JSON.parse(texte);
  } catch {
    return refus(400);
  }
  if (corps !== null && typeof corps === 'object' && 'trace' in corps) {
    const { trace, ...reste } = corps;
    if (Object.keys(reste).length > 0) return refus(400);
    try {
      return refus(CODE_DU_MOT[await noterTrace(acces.userId, trace)]);
    } catch (err) {
      rapporterErreur('formation.traces', err);
      return refus(500);
    }
  }
  return Response.json(await jouerExerciceAction(corps), { headers: PRIVE });
}
