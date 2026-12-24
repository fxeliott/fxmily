import Link from 'next/link';
import type { ReactNode } from 'react';

import { COPY } from '@/lib/pedagogie/copy';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import { lireRevisionsDues } from '@/lib/pedagogie/revisions-lecture';

/**
 * The calm « À revoir » block of the formation: present only when a question is due, its sentence and a link
 * to `/formation/revoir`. A state shown when he comes, never pushed: no count, no date to come, no badge ; and never
 * the filled button of the screen (`bouton-plein.ts` names the one gesture of the module, a review is not it). A read
 * that fails shows nothing: the home of the formation never breaks for a review.
 *
 * The page is the gate and gives `userId`: the block is rendered on every load of a module, and a second read of his
 * session here was one read more per load, whose failure turned the whole home into a 404 after the page let him in.
 */
export async function BlocARevoir({
  userId,
  sinon = null,
}: {
  userId: string;
  /** What takes its line when no question is due: one thing to do at a time beside the gesture of the module. */
  sinon?: ReactNode;
}) {
  let due = false;
  try {
    due = (await lireRevisionsDues(userId, new Date())).length > 0;
  } catch (err) {
    rapporterErreur('formation.read', err);
  }
  if (!due) return sinon;
  return (
    <section className="fx-revoir" aria-labelledby="fx-revoir-bloc">
      <h2 id="fx-revoir-bloc" className="fx-surtitre">
        {COPY['revoir.titre']}
      </h2>
      <p>{COPY['revoir.attend']}</p>
      <Link href="/formation/revoir" className="fx-btn fx-btn-calme">
        {COPY['revoir.bouton']}
      </Link>
    </section>
  );
}
