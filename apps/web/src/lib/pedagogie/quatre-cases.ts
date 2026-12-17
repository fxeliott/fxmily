/**
 * The four cases of card 7, read from its block: pure, shared by the drawing (components/pedagogie/carte/schemas/
 * quatre-cases.tsx) and by the action that keeps where a member filed his two trades (`jouerExerciceAction`: the words
 * it stores are the decisions of the served card, never a text of the client). One reader, never two.
 */
export type Cellule = { ligne: string; decision: string; resultat: string; verdict: string };

/** « Bonne décision, trade gagnant : refais pareil. » into its decision, its result and its verdict, word for word. */
export function lireCellule(ligne: string): Cellule | null {
  const m = /^(.+?),\s(.+?)\s:\s(.+)$/u.exec(ligne.trim());
  return m ? { ligne: ligne.trim(), decision: m[1]!, resultat: m[2]!, verdict: m[3]! } : null;
}

/** The decisions and the results in the order of the block, and each cell at [result][decision]. */
export function lireMatrice(lignes: readonly string[]) {
  const cellules = lignes.map(lireCellule).filter((c): c is Cellule => c !== null);
  const decisions = [...new Set(cellules.map((c) => c.decision))];
  const resultats = [...new Set(cellules.map((c) => c.resultat))];
  const a = (r: string, d: string) => cellules.find((c) => c.resultat === r && c.decision === d);
  return { decisions, resultats, grille: resultats.map((r) => decisions.map((d) => a(r, d))) };
}
