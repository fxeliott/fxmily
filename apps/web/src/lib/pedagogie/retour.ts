import 'server-only';

import { PRIVACY_SECTION_9, type BlocDuTexte } from '@/lib/legal/preavis-formation';

import { COPY, type CleCopy } from './copy';
import type { FaitsMembre, OuEnEst } from './faits';
import { lireRevisionsDues, type RevisionLue } from './revisions-lecture';

/**
 * The head of the formation home for a member who comes back after an absence (`ou.retour`): the card he was on, one
 * review at most, on the last card he finished, then the way back to it. Nothing new is kept and nothing is ever sent:
 * it is all read from what is there. The words are proposed, none of them approved by the owner yet.
 */
export const A_APPROUVER = {
  'retour.carte': 'Tu en étais à la carte « {nom} ».',
  'retour.etape': "Tu en étais à l'étape « {nom} ».",
  'retour.bouton': 'Reprends ici',
  // The name of the button for a screen reader: it begins with its visible words (WCAG 2.5.3).
  'retour.bouton.aria': 'Reprends ici\u00a0: {nom}',
  // The privacy text, section 9, one sentence more after the moments it names for this: the setting waits for it.
  'confidentialite.retour':
    'L’endroit où tu t’es arrêté se recalcule aussi quand tu rouvres la formation, pour t’y ramener.',
} as const;

/**
 * The setting of the return, off by default: the home stays as it was and nothing more is read. On takes
 * `PEDAGOGIE_RETOUR=oui` in the app's environment and section 9 of the privacy text saying the three things this screen
 * does: the app works out where he stopped after a week without a gesture, does it too when he opens the formation again
 * (`confidentialite.retour`, above), and asks two reviews a day at most. One missing is off.
 */
export function retourAllume(section9: readonly BlocDuTexte[] = PRIVACY_SECTION_9): boolean {
  if (process.env.PEDAGOGIE_RETOUR !== 'oui') return false;
  const texte = JSON.stringify(section9);
  return (
    texte.includes('si tu n’as rien fait dans la formation depuis une semaine') &&
    texte.includes('quand tu rouvres la formation') &&
    texte.includes('Deux questions au plus par 24 heures')
  );
}

/**
 * Whether he comes back to a module he had begun, a step of it still open. Never on the first passage to a module (his
 * return on his sentence is due, so no step is open, or nothing is done in it yet), nor once all is done.
 */
export function estUnRetour(
  ou: OuEnEst,
  faits: Pick<FaitsMembre, 'actes' | 'sousUnites'>,
): boolean {
  const { module } = ou;
  if (!ou.entreeVue || !ou.retour || !module || !ou.etape) return false;
  return (
    (faits.actes[module]?.soumis.size ?? 0) > 0 ||
    [...faits.sousUnites].some((cle) => cle.startsWith(`${module}.`))
  );
}

/** What names the place he stopped at: the title of his card, or his step when it is not a card. */
export function motsDuRetour(
  carte: string | null,
  etape: string,
): { readonly phrase: string; readonly bouton: string } {
  const cle = `carte.titre.${carte}`;
  const titre = cle in COPY ? COPY[cle as CleCopy] : null;
  const nom = titre ?? etape;
  return {
    phrase: A_APPROUVER[titre ? 'retour.carte' : 'retour.etape'].replace('{nom}', () => nom),
    bouton: A_APPROUVER['retour.bouton.aria'].replace('{nom}', () => nom),
  };
}

/**
 * The one question of a return: a review already due on the last card he finished, none otherwise. It is one of the two
 * of the day, by the rule that counts them (`revisionsDues`), never a third ; the other one keeps its order.
 */
export async function revisionDuRetour(
  userId: string,
  maintenant: Date,
): Promise<RevisionLue | null> {
  if (!retourAllume()) return null;
  return (await lireRevisionsDues(userId, maintenant, true))[0] ?? null;
}
