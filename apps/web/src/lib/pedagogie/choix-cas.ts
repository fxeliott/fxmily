/**
 * Which case question a review asks: the reserve (`banque-cas`) holds questions written for the reviews only, a
 * new situation at each return of a notion. Pure: no I/O, no clock read, no chance, so the page and the action that
 * judges the answer always name the same question.
 */
import type { ItemBanque, ItemCas } from './banques';
import { noteDe } from './calendrier';
import type { LigneRevision } from './revisions';

/** A question of the course (the test, the video) has no level of its own: it counts as the first one. */
const CRAN_DU_COURS = 1;

/**
 * The case to ask on this notion, among those he never answered ; undefined when none is left (the review then asks the
 * question of today: nothing is lost). `lignes`: his counted answers on the notion, oldest first. `vus`: every question
 * he ever answered, whatever its notion was then.
 *
 * The level starts from the last case he answered. Right and sure: one level up. Right with a doubt: the same. Missed or
 * guessed: the same or simpler, and first a case with the trap he just fell into. A level the reserve does not hold
 * falls back on the closest simpler one, and only then on a harder one. A case that cannot be asked now (`posable`) is
 * never chosen, but keeps the level of his answer to it.
 */
export function choisirCas(
  reserve: readonly ItemCas[],
  notionId: string,
  lignes: readonly LigneRevision[],
  vus: ReadonlySet<string>,
  posable: (c: ItemCas) => boolean = () => true,
): ItemCas | undefined {
  const crans = new Map(reserve.map((c) => [c.id, c.difficulte] as const));
  const dernier = lignes[lignes.length - 1];
  const dernierCran = lignes.map((l) => crans.get(l.itemId)).filter((c) => c !== undefined);
  const base = dernierCran[dernierCran.length - 1] ?? CRAN_DU_COURS;
  const note = dernier ? noteDe(dernier) : 'rate';
  const vise = note === 'sur' ? base + 1 : base;
  const piege = note === 'rate' ? (dernier?.piege ?? null) : null;
  // Never harder than aimed at while a simpler one is left, then his own trap, then the closest level.
  const cle = (c: ItemCas): readonly number[] => [
    c.difficulte > vise ? 1 : 0,
    piege !== null && c.pieges.includes(piege) ? 0 : 1,
    Math.abs(vise - c.difficulte),
  ];
  return (
    reserve
      // A two-option case is found by chance one time out of two: never asked, as every question of the reviews.
      .filter(
        (c) => c.notionId === notionId && c.options.length !== 2 && !vus.has(c.id) && posable(c),
      )
      .map((c, i) => ({ c, cle: [...cle(c), i] }))
      .sort((a, b) => a.cle.reduce((r, x, k) => r || x - b.cle[k]!, 0))[0]?.c
  );
}

/**
 * The code of the trap he chose, to keep with his answer and never to show him: null for a right answer, for a question
 * without traps, and when he named several options (no one trap is his).
 */
export function piegeChoisi(
  item: ItemBanque | ItemCas,
  choisies: readonly string[],
): string | null {
  if (!('pieges' in item) || choisies.length !== 1) return null;
  return item.pieges[item.options.indexOf(choisies[0]!)] ?? null;
}
