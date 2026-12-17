/**
 * The version of a course image in its address (visuel p8 §5, research W2 D3): the size and the modification time of
 * its file, base 36. The images route serves an illustration asked at its exact version `private, max-age=31536000,
 * immutable` (a year in the member's own cache, never a shared one) and any other address `no-store` ; a new file
 * gives a new address, so a member never keeps an old image. The versions of the plates of the phase 02 went with
 * them: no plate is served any more (REGLES l.536).
 */
export function versionDuFichier(s: { size: number; mtimeMs: number }): string {
  return `${s.size.toString(36)}-${Math.trunc(s.mtimeMs).toString(36)}`;
}
