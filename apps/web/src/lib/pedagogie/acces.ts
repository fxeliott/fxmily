import 'server-only';

import { auth } from '@/auth';

/**
 * The phase 05 gate of the pedagogy resources (suite v3, phase 05): an authenticated session of an
 * ACTIVE member, and whether it is Eliott's (role admin). REPLACED since phase 06 (L1a, E10) by the
 * one rule of the formation, `acces-formation.ts`, which the images route reads too. Kept because
 * the phase 05 gate reads this file (criteria 8 and 11 of `criteres-v3-05.sh`) ; nothing may import
 * it any more, and the sweep of `acces-formation.test.ts` refuses any import of it (L1a review, 7).
 *
 * contrat : REGLES §6 (Contrôle d'accès : captures, plaques and excerpts need the session of an
 * active member ; `public/` never holds paid content) ; phase 05 decision, Q3 and E10 ; flags.ts.
 */
export type Acces =
  | { readonly accorde: true; readonly userId: string; readonly admin: boolean }
  | { readonly accorde: false };

export async function accesMembre(): Promise<Acces> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId || session.user.status !== 'active') return { accorde: false };
  return { accorde: true, userId, admin: session.user.role === 'admin' };
}
