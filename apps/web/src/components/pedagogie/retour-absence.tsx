import Link from 'next/link';

import { RevisionEnFeuille } from '@/components/pedagogie/revision-en-feuille';
import { TitreQuiPrendLeFocus } from '@/components/pedagogie/titre-qui-prend-le-focus';
import { A_APPROUVER as MOTS, motsDuRetour } from '@/lib/pedagogie/retour';
import { revisionServie } from '@/lib/pedagogie/revision-servie';
import type { RevisionLue } from '@/lib/pedagogie/revisions-lecture';

/**
 * The first screen of the home for a member who comes back (`retour.ts`), in three parts laid where the module has its own:
 * the place he was at, for title ; one question when one is due on the last card he finished ; « Reprends ici ». No count
 * of days, no word on his absence. The title takes the focus, and the name of the module above it stays the `h1`.
 */
export function TitreDuRetour({ carte, etape }: { carte: string | null; etape: string }) {
  return (
    <TitreQuiPrendLeFocus id="retour-titre" className="fx-ligne-titre" niveau="h2">
      {motsDuRetour(carte, etape).phrase}
    </TitreQuiPrendLeFocus>
  );
}

/** Whether it is the one filled button of the screen (`plein`): not while his gesture is already on this page. */
export function ReprendsIci({
  carte,
  etape,
  href,
  plein,
}: {
  /** The card he is on ; null when his step is not a card. */
  carte: string | null;
  /** The name of his step. */
  etape: string;
  href: string;
  plein: boolean;
}) {
  return (
    <Link
      href={href}
      className={plein ? 'fx-btn' : 'fx-btn fx-btn-calme'}
      aria-label={motsDuRetour(carte, etape).bouton}
    >
      {MOTS['retour.bouton']}
    </Link>
  );
}

/** The one question of his return, behind the row of the reviews (`revision-en-feuille.tsx`) ; none due, nothing. */
export function RevisionDuRetour({ due }: { due: RevisionLue | null }) {
  return due ? <RevisionEnFeuille key={due.itemId} {...revisionServie(due)} /> : null;
}
