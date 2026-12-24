/**
 * The texts of a question, cut for the screen that shows one question at a time and never rewritten: put back together, the
 * pieces are the text of the bank, sign for sign. Pure.
 */

/** A sentence ends on its sign, the closing mark of a quote with it, and carries the space that follows. */
const FIN = /[.?!…](?:\s?»)?(?=\s|$)\s*/g;
const compte = (t: string, signe: string) => t.split(signe).length - 1;

/** The sentences of a text, in their order. A sign inside a quote still open ends nothing. */
export function phrases(texte: string): readonly string[] {
  const pris: string[] = [];
  let debut = 0;
  for (const m of texte.matchAll(FIN)) {
    const fin = m.index + m[0].length;
    const morceau = texte.slice(debut, fin);
    if (compte(morceau, '«') > compte(morceau, '»')) continue;
    pris.push(morceau);
    debut = fin;
  }
  if (debut < texte.length) pris.push(texte.slice(debut));
  return pris;
}

/** A statement: what is told, then what is asked, its last sentence. One sentence alone is what is asked. */
export function couperEnonce(enonce: string): { readonly recit: string; readonly demande: string } {
  const p = phrases(enonce);
  return { recit: p.slice(0, -1).join(''), demande: p.at(-1) ?? '' };
}

const PETITS = /^(?:le|la|les|l'|du|de la|un|une|des|que|tu|a)\s+/;
const nu = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(PETITS, '')
    .replace(/[.?!]$/, '')
    .trim();
const mots = (t: string) => t.split(/[^a-z0-9]+/).filter((m) => m.length > 2);

/** « Le stop 2. », « La bougie A. »: the name a place of the chart carries, or null when an option names no place. */
export const nomDuLieu = (option: string): string => nu(option);

/**
 * Which answer a sentence of the explanation speaks of, so the image shows it while it is read: the answer it names (« le
 * stop 2 », « la bougie A »), else the wrong one it takes apart (« X tente parce que », the way the bank writes), else the
 * right one. It only lights a line of the screen: a miss lights the right answer, never a wrong word.
 */
export function visee(options: readonly string[], bonne: number, phrase: string): number {
  const dit = nu(phrase);
  const nommees = options.flatMap((o, k) => {
    const n = nu(o);
    return n.length > 3 && / [a-z0-9]$/.test(n) && new RegExp(`\\b${n}\\b`).test(nu(` ${phrase}`))
      ? [k]
      : [];
  });
  if (nommees.length === 1) return nommees[0]!;
  const tente = /\btente(?:nt)?\b/.exec(dit);
  if (!tente) return bonne;
  const tete = dit.slice(0, tente.index);
  let [pres, force] = [bonne, 0];
  options.forEach((o, k) => {
    const siens = mots(nu(o));
    const part =
      siens.filter((m) => tete.includes(m.slice(0, 5))).length / Math.max(1, siens.length);
    if (k !== bonne && part > force) [pres, force] = [k, part];
  });
  return pres;
}
