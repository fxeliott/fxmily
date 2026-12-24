/**
 * « Trier », the sorting game that ends five cards (prop firms, TradingView), read from its block: pure, shared by the
 * drawing (components/pedagogie/carte/schemas/trier.tsx) and its tests. One reader, never two.
 *
 * The block, one line one thing: an optional « Règle : » first (the fictitious page the exercise gives to read), then
 * « Cases : a ; b ; c » (two to five cases, each named once), then one line per element, « text | case | why » (three
 * to eight elements, each text once), its case one of the names above, word for word. Any other line reads as null,
 * and the card shows the stand-in (juger-dessins refuses it): an exercise whose answer is wrong or missing never
 * reaches a member. A case may hold no element: a name he can choose and must learn to leave.
 */
export type ElementTri = {
  readonly texte: string;
  /** Its case, a rank in `cases`. */
  readonly case: number;
  readonly pourquoi: string;
};
export type Tri = {
  readonly regle: string | null;
  readonly cases: readonly string[];
  readonly elements: readonly ElementTri[];
};

export const CASES_MIN = 2;
/** Five, not four: the card of The5ers offers five answers, two of them to leave aside. */
export const CASES_MAX = 5;
export const ELEMENTS_MIN = 3;
export const ELEMENTS_MAX = 8;

const RE_REGLE = /^Règle\s*:\s*(\S.*)$/u;
const RE_CASES = /^Cases\s*:\s*(\S.*)$/u;

export function lireTri(lignes: readonly string[]): Tri | null {
  const regle = RE_REGLE.exec(lignes[0] ?? '')?.[1]?.trim() ?? null;
  const debut = regle === null ? 0 : 1;
  const tete = RE_CASES.exec(lignes[debut] ?? '');
  if (!tete) return null;
  const cases = tete[1]!.split(';').map((c) => c.trim());
  if (
    cases.length < CASES_MIN ||
    cases.length > CASES_MAX ||
    cases.some((c) => c === '') ||
    new Set(cases).size !== cases.length
  )
    return null;
  const elements: ElementTri[] = [];
  for (const ligne of lignes.slice(debut + 1)) {
    const parts = ligne.split('|').map((p) => p.trim());
    if (parts.length !== 3 || parts.some((p) => p === '')) return null;
    const rang = cases.indexOf(parts[1]!);
    if (rang < 0) return null;
    elements.push({ texte: parts[0]!, case: rang, pourquoi: parts[2]! });
  }
  if (
    elements.length < ELEMENTS_MIN ||
    elements.length > ELEMENTS_MAX ||
    new Set(elements.map((e) => e.texte)).size !== elements.length
  )
    return null;
  return { regle, cases, elements };
}

/** The elements he filed in another case than theirs, in the order of the block ; one not yet filed is not counted. */
export function aRevoir(tri: Tri, choix: ReadonlyMap<number, number>): number[] {
  return tri.elements.flatMap((e, i) => {
    const c = choix.get(i);
    return c !== undefined && c !== e.case ? [i] : [];
  });
}
