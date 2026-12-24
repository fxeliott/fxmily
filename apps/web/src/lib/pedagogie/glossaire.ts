/**
 * Closed glossary of the pedagogy module (suite v3, phase 03, U6).
 *
 * contrat : REGLES §8 (one name per concept, extension by traced addition, never by reuse ; words
 * already taken in the app), §13 and D21 (the "Ichor" entry
 * exists, nothing is plugged in). The admitted anglicisms and the unified notation stay in REGLES §8
 * until a phase that lints course text needs them in code.
 *
 * This file names things ; what each thing is, in the app's voice, lives in `copy.ts` under
 * `glossaire.<nom>` (one place for all interface copy). Every list is a closed tuple: a word missing
 * here does not exist for a pedagogical object.
 */
import type { Ligne, Moment, Scene } from './scene';

/** The pedagogical objects, one name each, in the order of REGLES §8. */
export const OBJETS = [
  'module',
  'etape',
  'carte',
  'bloc',
  'notion',
  'enonce',
  'test-de-notion',
  'question-libre',
  'auto-evaluation',
  'exercice-de-replay',
  'compte-rendu',
  'correction',
  'satellite',
  'palier',
  'routine',
  'passage',
] as const;
export type Objet = (typeof OBJETS)[number];

/** Tools named in the course, never plugged in (D21). Their definition is `glossaire.<id>` in copy.ts. */
export const OUTILS_NOMMES = ['ichor'] as const;

/**
 * Words already taken in the app, forbidden as the name of a pedagogical object (REGLES §8).
 * The interface word of the notion test is "Vérifie ce que tu sais faire", never "QCM".
 */
export const MOTS_PRIS = [
  { mot: 'carte mentale', raison: 'MentalMapCard existe' },
  { mot: 'Entraînement', raison: 'le mode /training porte ce mot seul' },
  { mot: 'Séances', raison: 'la section des séances existe' },
  { mot: 'QCM', raison: "jamais comme mot d'interface" },
  { mot: 'entraînement terminé', raison: "l'entraînement ne se termine jamais (D16)" },
] as const;

/**
 * The words of the trade a beginner has never heard, each with the forms a card writes. Their short meaning is `mot.<name>`
 * in copy.ts. In a card in scene nobody marks them: the first time one is written, one touch opens its meaning over the scene
 * (`motsDesVues`), and a word only the stage shows is announced by its card (`@mots`), or the card is refused.
 */
export const MOTS_DU_METIER = {
  trade: ['trade', 'trades'],
  direct: ['direct', 'directs'],
  entrée: ['entrée', 'entrées'],
  stop: ['stop', 'stops'],
  lot: ['lot', 'lots'],
  risque: ['risque', 'risques'],
  bougie: ['bougie', 'bougies'],
  mèche: ['mèche', 'mèches'],
  taille: ['taille', 'tailles'],
  courtier: ['courtier', 'courtiers'],
  signal: ['signal', 'signaux'],
  position: ['position', 'positions'],
} as const;
export type MotDuMetier = keyof typeof MOTS_DU_METIER;
const FORMES: ReadonlyMap<string, MotDuMetier> = new Map(
  Object.entries(MOTS_DU_METIER).flatMap(([nom, formes]) =>
    formes.map((f) => [f, nom as MotDuMetier] as const),
  ),
);
/** A text cut at its words: the odd pieces are words, the even ones what stands between them. */
export const enMorceaux = (texte: string): string[] => texte.split(/([\p{L}\p{N}]+)/u);
export const motDuMetier = (morceau: string): MotDuMetier | null =>
  FORMES.get(morceau.toLowerCase()) ?? null;
/** The words of the trade in a text, each once, in the order they are read. */
export const motsDans = (texte: string): readonly MotDuMetier[] => [
  ...new Set(enMorceaux(texte).flatMap((m) => motDuMetier(m) ?? [])),
];

/** Where a word can be touched, in the order it is looked for: never in the title when a line under it says it too. */
export const ZONES_TOUCHEES = ['dit', 'sur', 'source', 'titre'] as const;
export type ZoneTouchee = (typeof ZONES_TOUCHEES)[number];
export interface MotsDeLaVue {
  /** The words to mark where they are read. */
  readonly ou: Readonly<Partial<Record<ZoneTouchee, readonly MotDuMetier[]>>>;
  /** Those that stand in a button, in a reason to come, or on the stage: named under the words, to be touched there. */
  readonly noms: readonly MotDuMetier[];
}
const toujours = (l: readonly Ligne[]) =>
  l.filter((x) => !x.si).map((x) => x.texte).join(' '); // prettier-ignore
/** Everything a moment, or a step, may show him, its touchable lines apart. */
function autresTextes({
  geste: g,
  dit,
  garde,
  gardeDit,
  chiffre,
  suite,
  mots,
  sourceApres,
}: Moment): string {
  const o = [chiffre?.unite, suite, sourceApres, gardeDit, ...dit.map((l) => l.texte), ...garde.map((l) => l.texte), ...mots]; // prettier-ignore
  if (g?.type === 'choix') o.push(...g.options.flatMap((x) => [x.texte, x.retour]));
  if (g?.type === 'nombre') o.push(g.unite, g.nom, g.vrai?.retour);
  if (g?.type === 'ranger') o.push(...g.cases, ...g.items.flatMap((x) => [x.texte, ...x.retours]));
  if (g?.type === 'fiche') o.push(...g.champs.flatMap((c) => [c.question, ...c.options]));
  if (g?.type === 'scene') o.push(g.consigne);
  return o.filter(Boolean).join(' ');
}
/** For each moment or step of a card, by its name: the words of the trade read there for the first time in this card. */
export function motsDesVues(moments: readonly Moment[]): ReadonlyMap<string, MotsDeLaVue> {
  const vus = new Set<MotDuMetier>();
  const par = new Map<string, MotsDeLaVue>();
  for (const v of moments.flatMap((m): readonly Moment[] => (m.pas.length > 0 ? m.pas : [m]))) {
    const lignes = { dit: toujours(v.dit), sur: v.sur, source: v.source, titre: v.titre };
    const ou: Partial<Record<ZoneTouchee, readonly MotDuMetier[]>> = {};
    for (const z of ZONES_TOUCHEES) {
      const neufs = motsDans(lignes[z]).filter((x) => !vus.has(x));
      if (neufs.length > 0) ou[z] = neufs;
      for (const x of neufs) vus.add(x);
    }
    const noms = motsDans(autresTextes(v)).filter((x) => !vus.has(x));
    for (const x of noms) vus.add(x);
    par.set(v.id, { ou, noms });
  }
  return par;
}

const textesDe = (v: unknown): string =>
  typeof v === 'string'
    ? v
    : typeof v === 'object' && v !== null
      ? Object.values(v).map(textesDe).join(' ')
      : '';
/**
 * What refuses a card in scene for its words: a name `@mots` does not know, and a word of the trade the stage writes (its
 * data) that no moment explains, or that is written for one moment and explained only after it.
 */
export function fautesDesMots({ moments, donnees }: Scene): readonly string[] {
  const fautes: string[] = [];
  const ou = motsDesVues(moments);
  const rang = new Map<MotDuMetier, number>();
  moments.forEach((m, i) => {
    for (const v of m.pas.length > 0 ? m.pas : [m]) {
      for (const x of v.mots)
        if (!Object.hasOwn(MOTS_DU_METIER, x)) fautes.push(`moment ${v.id} : mot inconnu : ${x}`);
      const la = ou.get(v.id)!;
      for (const x of [...Object.values(la.ou).flat(), ...la.noms])
        if (!rang.has(x)) rang.set(x, i);
    }
  });
  const { fiches: _fiches, etats, ...reste } = donnees;
  const dire = (texte: string, avant: number, quand: string) => {
    for (const x of motsDans(texte))
      if ((rang.get(x) ?? Infinity) > avant)
        fautes.push(
          `mots : « ${x} » est ecrit sur la scene${quand}, aucun moment ne l explique (@mots ${x})`,
        );
  };
  dire(textesDe(reste), moments.length - 1, '');
  for (const [k, e] of Object.entries(typeof etats === 'object' && etats !== null ? etats : {}))
    dire(
      textesDe(e),
      moments.findIndex((m) => m.id === k),
      ` au moment ${k}`,
    );
  return [...new Set(fautes)];
}
