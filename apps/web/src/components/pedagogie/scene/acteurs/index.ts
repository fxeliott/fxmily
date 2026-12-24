import type { NomActeur } from '@/lib/pedagogie/scene';

import type { FaireActeur } from '../kit';

/**
 * The actors by their name: one file for each, read only by the card that calls it. A new one is named in `ACTEURS`
 * (lib/pedagogie/scene.ts), says there what its data must hold (`JUGES`), and is found here: the types refuse one without
 * the other.
 */
export const ACTEURS_DE_SCENE: Record<NomActeur, () => Promise<{ readonly acteur: FaireActeur }>> =
  {
    lumieres: () => import('./lumieres'),
    marche: () => import('./marche'),
    remonter: () => import('./remonter'),
    cinq: () => import('./cinq'),
    corde: () => import('./corde'),
    foule: () => import('./foule'),
    cercle: () => import('./cercle'),
    avenirs: () => import('./avenirs'),
    riviere: () => import('./riviere'),
  };
