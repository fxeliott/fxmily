import 'server-only';

import type { ModuleId } from './parcours';

/**
 * The next video of each module, one line in « Ton parcours », and under the title of the module he is in, whose screen
 * has no path: the owner's accepted words, never reworded here. Never a date nor a number: it would be a promise. The
 * day a video is served, its line changes here.
 */
export const A_VENIR: Readonly<Record<ModuleId, string>> = {
  'independance-education': 'À venir\u00a0: une vidéo pour bien apprendre une notion.',
  'parametres-tradingview': 'À venir\u00a0: une vidéo sur le profil de volume.',
  'prop-firms': 'À venir\u00a0: la vidéo sur les règles des prop firms.',
  'comprehension-de-marche': 'À venir\u00a0: une vidéo sur le volume et la force.',
  'analyse-technique-et-gestion': "À venir\u00a0: une vidéo sur l'entrée agressive.",
  'gestion-du-risque': 'À venir\u00a0: une vidéo pour gérer ton risque.',
  'sites-importants': 'À venir\u00a0: une vidéo pour préparer ta semaine avec Ichor.',
};

/** The lines to show: none until `PEDAGOGIE_VIDEOS_A_VENIR=oui` in the app's environment, the path stays as it was. */
export function videosAVenir(): Readonly<Partial<Record<ModuleId, string>>> {
  return process.env.PEDAGOGIE_VIDEOS_A_VENIR === 'oui' ? A_VENIR : {};
}

/** The line of the home itself, under the sentence on the order of the modules: accepted word for word, same setting. */
const A_VENIR_ORDRE = "À venir\u00a0: pourquoi le graphique d'abord, l'économie après.";
export function ordreAVenir(): string | null {
  return process.env.PEDAGOGIE_VIDEOS_A_VENIR === 'oui' ? A_VENIR_ORDRE : null;
}
