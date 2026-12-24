import type { ReactNode } from 'react';

import { Feuille, OuvreFeuille } from '@/components/pedagogie/feuille';
import { COPY } from '@/lib/pedagogie/copy';

/** What every first screen of the formation carries: the risk statement, and the way back to the view the page opens on. */
const F_RISQUE = 'feuille-risque';

/** The first sentence of the risk statement, in sight in every view ; the whole of it one touch away. */
export function RisqueEnVue() {
  const texte = COPY['entree.risque.texte'];
  return (
    <OuvreFeuille id={F_RISQUE} className="fx-ligne-risque">
      {texte.slice(0, texte.indexOf('. ') + 1)}
    </OuvreFeuille>
  );
}

/** The risk statement, whole and the same in every state. */
export function FeuilleDuRisque() {
  return (
    <Feuille id={F_RISQUE} titre={COPY['entree.risque.titre']}>
      <h2>{COPY['entree.risque.titre']}</h2>
      <p>{COPY['entree.risque.texte']}</p>
      <p>{COPY['entree.risque.date']}</p>
    </Feuille>
  );
}

/** The way back to the view the page opens on: its title, which takes the focus. */
export function RetourALaVue({ vers, children }: { vers: string; children: ReactNode }) {
  return (
    <a href={`#${vers}`} className="fx-ligne-fil-lien">
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M10 3L5 8l5 5" />
      </svg>
      {children}
    </a>
  );
}
