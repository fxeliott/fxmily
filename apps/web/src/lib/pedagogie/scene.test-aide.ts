/**
 * A fictitious card for the trials of the format: written for no actor in particular (`acteur=essai`), it takes the one whose
 * data are only states, and a state for each of its moments. What it carries of its own (its sheets, a state too many) stays.
 */
export function carteDEssai(texte: string): string {
  const ids = [...texte.matchAll(/^::: moment id=(\S+)$/gm)].map((m) => [m[1]!, {}] as const);
  return texte.replace(/^::: scene acteur=essai\n([\s\S]*?)\n:::$/m, (_, corps: string) => {
    const [tete = '', brut] = corps.split(/^@donnees /m);
    const lues = brut === undefined ? {} : (JSON.parse(brut) as { etats?: object });
    const etats = { ...Object.fromEntries(ids), ...lues.etats };
    return `::: scene acteur=lumieres\n${tete.trimEnd()}\n@donnees ${JSON.stringify({ ...lues, etats })}\n:::`;
  });
}
