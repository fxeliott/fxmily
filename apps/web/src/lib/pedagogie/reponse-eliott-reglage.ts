import 'server-only';

import {
  PRIVACY_SECTION_9,
  relectureAnnoncee,
  type BlocDuTexte,
} from '@/lib/legal/preavis-formation';

import { COPY } from './copy';

/**
 * The setting of the owner's answers, off by default: nothing is shown, read or written while it is off. On takes three
 * things: `PEDAGOGIE_REPONSES_ELIOTT=oui` in the app's environment, the entry no longer telling members that nobody
 * answers them (`qui-lit.phrase`), and section 9 of the privacy text true once on: it names what is kept anew
 * (`confidentialite.garde`, reponse-eliott-mots.ts) and what the distress filter reads again
 * (`relectureAnnoncee`). One missing is off: the app never does what its own words deny.
 */
export function reponsesAllumees(
  phrase: string = COPY['qui-lit.phrase'],
  section9: readonly BlocDuTexte[] = PRIVACY_SECTION_9,
): boolean {
  if (process.env.PEDAGOGIE_REPONSES_ELIOTT !== 'oui') return false;
  return (
    !phrase.includes('Personne ne te répond ici') &&
    JSON.stringify(section9).includes('ce que tu demandes à Eliott') &&
    relectureAnnoncee(section9)
  );
}
