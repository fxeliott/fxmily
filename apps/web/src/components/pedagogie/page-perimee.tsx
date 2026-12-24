'use client';

import type { ResultatFormation } from '@/app/(pedagogie)/formation/actions';
import { COPY, type CleCopy } from '@/lib/pedagogie/copy';

/** What Next's client says when the answer of an action is not one: the sign-in page (his session ended), a gateway. */
export const REPONSE_INATTENDUE = 'An unexpected response was received from the server.';

/**
 * Whether a lost send can only be mended by reading the page again: the app was updated since (its actions changed
 * their ids, `UnrecognizedActionError`), his session ended (the sign-in page answers in place of the action), or the
 * gate of the action no longer knows him (`notFound()`, its digest). Sent again as is, each fails for ever. Any other
 * error (the network cut, first of all) keeps its new try. Read by the names Next gives them, not by its classes: the
 * test of this file reads both in the installed Next, so an upgrade that changes them turns red.
 */
export function pagePerimee(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const { digest } = err as { digest?: unknown };
  return (
    err.name === 'UnrecognizedActionError' ||
    err.message === REPONSE_INATTENDUE ||
    (typeof digest === 'string' && digest.startsWith('NEXT_HTTP_ERROR_FALLBACK;'))
  );
}

/**
 * What a refused send says, by the error the server named ; null when the call itself failed, `perte` then says how: a
 * page out of date is told to reload, never to try again.
 */
export function erreurDe(r: ResultatFormation | null, perte?: unknown): CleCopy {
  if (r === null && pagePerimee(perte)) return 'carte.erreur.invalide';
  if (r && !r.ok && r.error === 'unknown_item') return 'carte.erreur.item-inconnu';
  if (r && !r.ok && r.error !== 'unknown') return 'carte.erreur.invalide';
  return 'carte.erreur.inconnue';
}

/** « Recharger la page », in the place of the button that would only fail again. */
export function RechargerLaPage({ calme = false }: { calme?: boolean }) {
  return (
    <button
      type="button"
      className={calme ? 'fx-btn fx-btn-calme' : 'fx-btn'}
      onClick={() => window.location.reload()}
    >
      {COPY['carte.question.recharger']}
    </button>
  );
}
