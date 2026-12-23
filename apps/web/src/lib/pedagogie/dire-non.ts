import { lireGraphique, type Graphique } from './dire-non-graphique';

/**
 * « Dire non », the exercise of the gates, read from its block: pure, shared by the drawing (components/pedagogie/
 * carte/schemas/dire-non.tsx) and by the action that keeps what a member chose (`jouerExerciceAction`: a gesture names
 * a situation of the served card). One reader, never two.
 *
 * The block, one line one thing: « Portes : a ; b ; c » once, then for each situation « Situation : the trade »,
 * its facts (`- `), « Porte : » the one gate that says no (its name in the list, or « aucune »), « Pourquoi : » and,
 * when he has words for it, « Mots : ». Every situation has its chart (dire-non-graphique.ts), or none has. A block that
 * breaks this form reads as null, and the loading refuses its card (juger-dessins): an exercise whose answer is wrong or
 * missing never reaches a member.
 */
export type Situation = {
  readonly trade: string;
  readonly faits: readonly string[];
  /** The gate that says no, its rank in `portes` ; null when none does. */
  readonly porte: number | null;
  readonly pourquoi: string;
  readonly mots: string | null;
  readonly graphique: Graphique | null;
};
export type DireNon = {
  readonly portes: readonly string[];
  readonly situations: readonly Situation[];
};

/** The most a gesture can name: the payload of the journal is bounded before the served card is read. */
export const SITUATIONS_MAX = 20;
const AUCUNE = 'aucune';
const RE_CHAMP = /^(Portes|Situation|Porte|Pourquoi|Mots|Graphique|Zone|Vu|Montre)\s*:\s*(.+)$/u;

export function lireDireNon(lignes: readonly string[]): DireNon | null {
  let portes: readonly string[] = [];
  const situations: {
    trade: string;
    faits: string[];
    porte?: number | null;
    pourquoi?: string;
    mots: string | null;
    trace: { champ: string; valeur: string }[];
  }[] = [];
  for (const ligne of lignes) {
    const courante = situations.at(-1);
    if (ligne.startsWith('- ')) {
      if (!courante) return null;
      courante.faits.push(ligne.slice(2).trim());
      continue;
    }
    const champ = RE_CHAMP.exec(ligne);
    if (!champ) return null;
    const valeur = champ[2]!.trim();
    if (champ[1] === 'Portes') {
      if (portes.length > 0 || courante) return null;
      portes = valeur.split(';').map((p) => p.trim());
      if (portes.some((p) => p === '') || new Set(portes).size !== portes.length) return null;
    } else if (champ[1] === 'Situation') {
      situations.push({ trade: valeur, faits: [], mots: null, trace: [] });
    } else if (!courante) {
      return null;
    } else if (champ[1] === 'Porte') {
      const rang = portes.indexOf(valeur);
      if (courante.porte !== undefined || (rang < 0 && valeur !== AUCUNE)) return null;
      courante.porte = rang < 0 ? null : rang;
    } else if (champ[1] === 'Pourquoi') {
      if (courante.pourquoi !== undefined) return null;
      courante.pourquoi = valeur;
    } else if (champ[1] !== 'Mots') {
      courante.trace.push({ champ: champ[1]!, valeur });
    } else {
      if (courante.mots !== null) return null;
      courante.mots = valeur;
    }
  }
  if (portes.length < 2 || situations.length === 0 || situations.length > SITUATIONS_MAX)
    return null;
  const lues: Situation[] = [];
  for (const { trade, faits, porte, pourquoi, mots, trace } of situations) {
    if (faits.length === 0 || porte === undefined || pourquoi === undefined) return null;
    const graphique = trace.length > 0 ? lireGraphique(trace) : null;
    if (trace.length > 0 && graphique === null) return null;
    lues.push({ trade, faits, porte, pourquoi, mots, graphique });
  }
  if (new Set(lues.map((s) => s.graphique === null)).size > 1) return null;
  return { portes, situations: lues };
}

export type Choix = 'passe' | 'prends';

/** Was it the right call ? Passing where a gate says no, taking where none does. */
export const juste = (s: Situation, choix: Choix): boolean =>
  (choix === 'passe') === (s.porte !== null);

/**
 * What his choices show, once every situation played: the gates he did not see (each named once, in the order of the
 * gates) and how many good trades he let go. The two are never added up: refusing everything is not knowing how.
 */
export function bilanDireNon(d: DireNon, choix: ReadonlyMap<number, Choix>) {
  const manquees = d.situations.flatMap((s, i) => {
    const c = choix.get(i);
    return c !== undefined && !juste(s, c) ? [i] : [];
  });
  const rangs = new Set(manquees.map((i) => d.situations[i]!.porte));
  return {
    manquees,
    portes: d.portes.filter((_, i) => rangs.has(i)),
    laisses: manquees.filter((i) => d.situations[i]!.porte === null).length,
  };
}
