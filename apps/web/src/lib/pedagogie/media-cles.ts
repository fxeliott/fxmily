import { MODULES } from './parcours';

/**
 * The closed grammar of a course image key: the forms the private content
 * repository uses, and nothing else. `captures/<id>/<id>_<n>.(webp|avif)` (the id of the directory is
 * repeated in the file name), `plaques/<module>.(webp|avif)` and `illustrations/<name>.(webp|avif)` (a
 * module's cover `<module>-<theme>`, its layer `<module>-p<n>-<theme>`, a video's thumbnail `<id>-<theme>`, the
 * theme `clair` or `sombre` ; the route serves one only while its index names it). A character whitelist is checked
 * first, so no encoding, separator or control character ever reaches the pattern.
 *
 * Pure : no disk, no request. The media route calls it before any file access ; the content gate
 * runs it on the real names of the content repository (only their count is printed).
 */
export const TYPES_MEDIA = { webp: 'image/webp', avif: 'image/avif' } as const;
export type ExtensionMedia = keyof typeof TYPES_MEDIA;

/**
 * The strong moments of a module that carry an illustration of their own (product decision: the peak and the strong
 * moments, card 8 and the mirror), each with its number of layers. A closed list: a moment's image
 * is `illustrations/<module>-<moment>(-pN)-<theme>`, and nothing else is served.
 */
export const MOMENTS_ILLUSTRATION = { 'carte-8': 5, miroir: 2 } as const;
export type MomentIllustration = keyof typeof MOMENTS_ILLUSTRATION;

const ALPHABET = /^[a-z0-9/_.-]{1,96}$/;
const CLE = new RegExp(
  `^(?:captures/([0-9]{6,12})/\\1_[0-9]{1,4}|plaques/(?:${MODULES.join('|')})|illustrations/(?:(?:${MODULES.join('|')})(?:-(?:${Object.keys(MOMENTS_ILLUSTRATION).join('|')}))?(?:-p[1-9][0-9]?)?|[0-9]{6,12})-(?:clair|sombre))\\.(webp|avif)$`,
);

/** The extension of a valid key, or null when the key is off the grammar. */
export function extensionMedia(cle: string): ExtensionMedia | null {
  if (!ALPHABET.test(cle)) return null;
  const m = CLE.exec(cle);
  return m ? (m[2] as ExtensionMedia) : null;
}
