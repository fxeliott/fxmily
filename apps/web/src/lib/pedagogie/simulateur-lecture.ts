/**
 * Reading helpers of the risk simulator (cards 5 and 7, DECISIONS-S13 D1): what the screen needs to point at, on top
 * of the engine in simulateur.ts, whose logic stays untouched. Pure functions, no import, so a plain node:test can
 * run them and check them against the engine itself.
 *
 * Why a second file: the engine returns the length of the longest losing streak and the size of the deepest fall,
 * not WHERE they are; the screen must highlight them on the path, mark the doubled trades (card 7, the four cases),
 * pile the 100 dots, and write every number so that no sentence carries a forbidden formula (« 0 % », « 100 % »).
 */

/** Longest run of losses: index of its first trade and its length; the first one when two are as long. */
export function serieLaPlusLongue(issues: readonly boolean[]): { debut: number; longueur: number } {
  let debut = -1;
  let longueur = 0;
  let courant = 0;
  for (let i = 0; i < issues.length; i++) {
    courant = issues[i] ? 0 : courant + 1;
    if (courant > longueur) {
      longueur = courant;
      debut = i - courant + 1;
    }
  }
  return { debut, longueur };
}

/**
 * Deepest fall from a previous high: indexes in `capital` (index 0 = the start) of that high and of the low, and its
 * size in percent of the high, computed exactly as the engine computes creuxMaxPct.
 */
export function pireBaisse(capital: readonly number[]): {
  sommet: number;
  creux: number;
  pct: number;
} {
  let haut = 0;
  let meilleur = { sommet: 0, creux: 0, pct: 0 };
  for (let i = 1; i < capital.length; i++) {
    if (capital[i]! > capital[haut]!) haut = i;
    const pct = ((capital[haut]! - capital[i]!) / capital[haut]!) * 100;
    if (pct > meilleur.pct) meilleur = { sommet: haut, creux: i, pct };
  }
  return meilleur;
}

/**
 * Under « je double après une perte » the size doubles with each loss in a row and comes back after a win: every
 * trade that follows a loss is played above the planned size (card 7: a deviation from the rule, not a cost).
 */
export function tradesDoubles(issues: readonly boolean[]): boolean[] {
  return issues.map((_, i) => i > 0 && issues[i - 1] === false);
}

/**
 * Quantile dot plot: the column (`pas` percent wide, on an axis from 0 to 100) and the row of each value, in the order
 * given. A value at or past the last column stays in the last one.
 */
export function empiler(
  valeurs: readonly number[],
  pas: number,
): { colonne: number; rang: number }[] {
  const derniere = Math.ceil(100 / pas) - 1;
  const hauteur = new Map<number, number>();
  return valeurs.map((v) => {
    const colonne = Math.max(0, Math.min(derniere, Math.floor(v / pas)));
    const rang = hauteur.get(colonne) ?? 0;
    hauteur.set(colonne, rang + 1);
    return { colonne, rang };
  });
}

const INSECABLE = String.fromCharCode(0xa0);

/**
 * A percent for the member: French comma and a no-break space, one decimal under 10, whole above. Never written as 100:
 * a fall that rounds up to it is written 99 (the account is « vidé » below 1 %, and the screen says so instead).
 */
export function formaterPct(v: number): string {
  if (v < 10) return `${v.toFixed(1).replace('.', ',')}${INSECABLE}%`;
  return `${Math.min(99, Math.round(v))}${INSECABLE}%`;
}

/** Fills `{cle}` in a sentence of the copy. */
export function remplir(
  modele: string,
  valeurs: Readonly<Record<string, string | number>>,
): string {
  return modele.replace(/\{(\w+)\}/g, (tout, cle: string) =>
    cle in valeurs ? String(valeurs[cle]) : tout,
  );
}

export type LectureRisque =
  | { etat: 'ok'; valeur: number }
  | { etat: 'vide' | 'illisible' | 'hors-bornes' };

/** The member's risk as he typed it (comma or dot, an optional « % »): a number inside the bounds, or why not. */
export function lireRisque(saisie: string, min: number, max: number): LectureRisque {
  const t = saisie.trim().replace(/\s*%$/, '').replace(',', '.');
  if (t === '') return { etat: 'vide' };
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(t)) return { etat: 'illisible' };
  const valeur = Number(t);
  if (!(valeur >= min && valeur <= max)) return { etat: 'hors-bornes' };
  return { etat: 'ok', valeur };
}

/** The optional prediction: a whole number of losses in a row, from 1 to the number of trades; anything else is none. */
export function lirePrediction(saisie: string, nombreDeTrades: number): number | null {
  const t = saisie.trim();
  if (!/^\d{1,4}$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 && n <= nombreDeTrades ? n : null;
}
