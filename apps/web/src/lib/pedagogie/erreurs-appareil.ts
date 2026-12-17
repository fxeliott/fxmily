/**
 * The app's own error service for every page goes to the rebuild; this is the lighter way: the
 * browser errors of the formation, counted per Paris day and per class of device, in `formation_erreurs_appareil`.
 * Never a member: no user id, no error text, no page, no browser version. The class is read by the server from the
 * `user-agent` the browser sends anyway; the screen sends an empty request (`garde-erreurs.tsx`).
 *
 * Pure: read by the route (`app/api/formation/erreur/route.ts`), by the guard of the screen and by the numbers of the
 * opening (`chiffres-core.ts`). The migration's check constraint lists the same three classes (pinned by
 * erreur-route.test.ts).
 */

/** The address the guard posts to, and the route's folder under `src/app` (pinned by erreur-route.test.ts). */
export const ADRESSE_ERREUR = '/api/formation/erreur';

export const CLASSES_APPAREIL = ['iphone', 'android', 'ordinateur'] as const;
export type ClasseAppareil = (typeof CLASSES_APPAREIL)[number];

/**
 * The bucket of one member, the route's own limiter: a page that fails at each load, reloaded again and again, or a
 * script with his cookie, adds at most this many errors in an hour (one more each six minutes after).
 */
export const SIGNAUX_PAR_HEURE = 10;

export function estClasseAppareil(valeur: string): valeur is ClasseAppareil {
  return (CLASSES_APPAREIL as readonly string[]).includes(valeur);
}

/**
 * The class of the device, from the `user-agent` alone. An iPad of iPadOS 13 and later says « Macintosh » and is
 * counted with the computers, as the server cannot tell it from a Mac; an older iPad too (it is no phone). Android
 * counts its tablets. No user-agent: null, the route refuses it (a browser always sends one).
 */
export function classeAppareil(userAgent: string | null): ClasseAppareil | null {
  if (!userAgent?.trim()) return null;
  if (/\b(?:iPhone|iPod)\b/u.test(userAgent)) return 'iphone';
  if (/\bAndroid\b/u.test(userAgent)) return 'android';
  return 'ordinateur';
}
