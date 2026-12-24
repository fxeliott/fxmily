import 'server-only';

import { PRIVACY_SECTION_9, type BlocDuTexte } from '@/lib/legal/preavis-formation';

import { A_APPROUVER } from './refus-mots';

/**
 * The setting of the noted refusals, off by default: nothing is shown, read or written while it is off. On takes
 * `PEDAGOGIE_REFUS=oui` in the app's environment AND, in section 9 of the privacy text, the very line that says what is
 * kept (`confidentialite.garde`, refus-mots.ts). One missing is off: the app keeps nothing it did not announce.
 */
export function refusAllumes(section9: readonly BlocDuTexte[] = PRIVACY_SECTION_9): boolean {
  return (
    process.env.PEDAGOGIE_REFUS === 'oui' &&
    section9.some((b) => b.items?.includes(A_APPROUVER['confidentialite.garde']))
  );
}
