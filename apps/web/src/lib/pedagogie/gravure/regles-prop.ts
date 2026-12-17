/**
 * The rules of a prop firm as the block of a card writes them, read into a table: one row per model, one column per family
 * of rules. Only the block's words, and all of them: the words that name a family become the head of its column, what no
 * family takes stays whole, as a note of its model. Nothing is worked out, no empty cell is filled. Of « Plancher (a name)
 * à a figure » the cell keeps the figure, first, then the name: « à » went with the head.
 */
export type Famille = 'objectif' | 'limite' | 'plancher' | 'jours' | 'levier';
export interface Cellule {
  /** The columns it stands in: one, or two neighbours when the block says both in one breath. */
  readonly familles: readonly Famille[];
  /** The word its line names this rule with, when it is not the head of the column ; '' otherwise. */
  readonly nom: string;
  readonly mots: string;
}
export interface Modele {
  readonly nom: string;
  /** The page it was read on, when the block names it ; '' otherwise. */
  readonly adresse: string;
  readonly cellules: readonly Cellule[];
  readonly notes: readonly string[];
}
export interface Tableau {
  readonly entetes: Readonly<Partial<Record<Famille, string>>>;
  readonly modeles: readonly Modele[];
  /** What holds for every model: the lines on commissions. */
  readonly pied: readonly string[];
}

/** Each family, the words of it a cell gives to the head of its column, and how a clause is known to be of it. */
const FAMILLES: readonly (readonly [Famille, RegExp | null, RegExp])[] = [
  ['limite', /^(limite du jour) /u, /^limite du jour /u],
  ['plancher', /^(Plancher) /u, /^Plancher /u],
  ['levier', /^(levier) /u, /^levier /u],
  ['objectif', /(objectifs?) /u, /objectif|épreuve/u],
  ['jours', null, /jours? (?:tradé|profitable)/u],
];
/** One breath for two families: « objectif … et plancher … ». */
const OBJECTIF_ET_PLANCHER = /objectif.* et plancher /u;

/** A figure said after its preposition, with or without a name in brackets before: the figure comes first. */
const A_NOMBRE = /^(?:(\([^)]*\)) )?à (\d+(?:,\d+)? %)(.*)$/u;
export const nombreDAbord = (mots: string) =>
  mots.replace(A_NOMBRE, (_, nom: string | undefined, nombre: string, suite: string) =>
    [nombre + suite, nom].filter(Boolean).join(' '),
  );

function cellule(clause: string): { familles: Famille[]; mots: string; entete: string } | null {
  if (OBJECTIF_ET_PLANCHER.test(clause))
    return { familles: ['objectif', 'plancher'], mots: clause, entete: '' };
  for (const [famille, nom, signe] of FAMILLES) {
    if (!signe.test(clause)) continue;
    const entete = nom ? (nom.exec(clause)?.[1] ?? '') : 'jours';
    const mots = nom ? nombreDAbord(clause.replace(nom, '')) : clause;
    return { familles: [famille], mots, entete };
  }
  return null;
}

/** A head of the block: « a name : », or « a name, its page : ». */
function tete(ligne: string): { nom: string; adresse: string } | null {
  const m = /^(.*?)\s*:$/u.exec(ligne);
  if (!m) return null;
  const a = /^(.*?), (\S+\.\S+)$/u.exec(m[1]!);
  return a ? { nom: a[1]!, adresse: a[2]! } : { nom: m[1]!, adresse: '' };
}

export function tableauDe(lignes: readonly string[]): Tableau {
  const entetes: Partial<Record<Famille, string>> = {};
  const modeles: { nom: string; adresse: string; cellules: Cellule[]; notes: string[] }[] = [];
  const pied: string[] = [];
  for (const ligne of lignes) {
    const t = tete(ligne);
    const modele = modeles.at(-1);
    if (t) modeles.push({ ...t, cellules: [], notes: [] });
    else if (!modele || / : .*commission|^Commissions? : /u.test(ligne)) pied.push(ligne);
    else if (ligne.includes(' : ')) modele.notes.push(ligne);
    else
      for (const clause of ligne.replace(/\.$/u, '').split(' ; ')) {
        const c = cellule(clause);
        if (!c || modele.cellules.some((d) => d.familles.some((f) => c.familles.includes(f)))) {
          modele.notes.push(clause);
          continue;
        }
        const famille = c.familles[0]!;
        if (c.entete) entetes[famille] ??= c.entete;
        const nom = c.entete === entetes[famille] ? '' : c.entete;
        modele.cellules.push({ familles: c.familles, nom, mots: c.mots });
      }
  }
  return { entetes, modeles, pied };
}

/** The columns a breath for several rules runs over: from its first to its last, when nothing else of its model is between. */
export function soufflesDe(
  modele: Modele,
  colonnes: readonly Famille[],
): readonly { readonly de: number; readonly a: number }[] {
  const dite = (f: Famille) => modele.cellules.find((c) => c.familles.includes(f));
  return modele.cellules.flatMap((c) => {
    const rangs = colonnes.flatMap((f, k) => (c.familles.includes(f) ? [k] : []));
    const [de = 0, a = 0] = [rangs[0], rangs.at(-1)];
    const libre = colonnes.slice(de, a + 1).every((f) => dite(f) === c || !dite(f));
    return rangs.length > 1 && libre ? [{ de, a }] : [];
  });
}

export interface CoteACote {
  readonly societes: readonly { readonly nom: string; readonly precision: string }[];
  /** The lines before the first company: kept whole, over the table. */
  readonly avant: readonly string[];
  readonly rangees: readonly {
    readonly entete: string;
    /** One cell per company, each the phrases of its line. */
    readonly cellules: readonly (readonly string[])[];
  }[];
}

/** The rule a line opens on, given to the head of its row. */
const REGLE = /^(base du jour|Plancher),? /u;

/**
 * Two companies, line against line: the rule one of them opens on is the head of the row of both ; a line that opens on
 * another rule keeps it.
 */
export function coteACote(lignes: readonly string[]): CoteACote {
  const groupes: { nom: string; precision: string; lignes: string[] }[] = [];
  const avant: string[] = [];
  for (const ligne of lignes) {
    const t = /^(.*?)\s*:$/u.exec(ligne);
    if (t) {
      const [nom = '', ...reste] = t[1]!.split(', ');
      groupes.push({ nom, precision: reste.join(', '), lignes: [] });
    } else (groupes.at(-1)?.lignes ?? avant).push(ligne);
  }
  const hauteur = Math.max(0, ...groupes.map((g) => g.lignes.length));
  return {
    societes: groupes.map(({ nom, precision }) => ({ nom, precision })),
    avant,
    rangees: Array.from({ length: hauteur }, (_, i) => {
      const deLaRangee = groupes.map((g) => g.lignes[i] ?? '');
      const entete = deLaRangee.map((l) => REGLE.exec(l)?.[1]).find(Boolean) ?? '';
      const sansTete = (l: string) =>
        REGLE.exec(l)?.[1] === entete ? nombreDAbord(l.replace(REGLE, '')) : l;
      return {
        entete,
        cellules: deLaRangee.map((l) => (l ? sansTete(l).replace(/\.$/u, '').split(' ; ') : [])),
      };
    }),
  };
}
