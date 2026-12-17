/**
 * Structure of the learning path. Structure only, never a course text.
 *
 * contrat : REGLES §8 ter (Structure du parcours, Slugs de module), §12 (two ways, one chain),
 * module order fixed for everyone, step by step (each step opened by a light proof
 * produced by the member).
 *
 * The order lives in `ORDRE`, a separate array; displayed numbers are computed from it and never
 * stored. A module id is a stable slug without ordinal. A Vimeo id is never a key of anything but
 * its own entry. Durations are the ones phase 02 froze in `contenu@/corpus/MANIFESTE.json`
 * (the CONTENU_SHA_02 pin); the build gate compares them.
 */
import type { CleCopy } from './copy';

/** Closed list of module slugs, in the order of the path (REGLES §8 ter, Slugs de module). */
export const MODULES = [
  'independance-education',
  'parametres-tradingview',
  'prop-firms',
  'comprehension-de-marche',
  'analyse-technique-et-gestion',
  'gestion-du-risque',
  'sites-importants',
] as const;
export type ModuleId = (typeof MODULES)[number];

/** Roles of a video in a module (REGLES §8 ter, Structure du parcours). */
export const ROLES_VIDEO = ['principale', 'satellite', 'archivee'] as const;
export type RoleVideo = (typeof ROLES_VIDEO)[number];

/** State of a module in the structure: open to the chain, or to come (never in the chain). */
export const ETATS_STRUCTURE = ['ouvert', 'a-venir'] as const;
export type EtatStructure = (typeof ETATS_STRUCTURE)[number];

/** Kinds of step a module chains (REGLES §12). */
export const TYPES_ETAPE = [
  'video',
  'carte',
  'auto-evaluation',
  'question-libre',
  'test-de-notion',
  'compte-rendu',
] as const;
export type TypeEtape = (typeof TYPES_ETAPE)[number];

/**
 * The light, immediate proof that opens a step (REGLES §12). Never a correction by Eliott,
 * never an answer of the accompaniment: those come after, they never lock anything.
 */
export const PREUVES = [
  'premiere-visite',
  'module-precedent-franchi',
  'video-lue-ou-declaree',
  'interaction-de-carte-soumise',
  'auto-evaluation-deposee',
  'question-libre-deposee',
  'test-tente',
  'compte-rendu-depose',
] as const;
export type Preuve = (typeof PREUVES)[number];

/** The proof each kind of step produces, which opens the next step. A failed test opens it too: it replays and never closes anything (REGLES §12). */
export const PREUVE_PRODUITE: Readonly<Record<TypeEtape, Preuve>> = {
  video: 'video-lue-ou-declaree',
  carte: 'interaction-de-carte-soumise',
  'auto-evaluation': 'auto-evaluation-deposee',
  'question-libre': 'question-libre-deposee',
  'test-de-notion': 'test-tente',
  'compte-rendu': 'compte-rendu-depose',
};

export type VideoParcours = {
  /**
   * The number of its key `<module>.video.<cle>`, written by hand, never its rank: unique in its
   * module and never reused, so a video remade at the same place takes the next number and never inherits the traces of
   * the old one. The numbers given first are the ranks they replaced (CONTRAT-DONNEES.md).
   */
  readonly cle: number;
  readonly vimeoId: string;
  readonly role: RoleVideo;
  readonly dureeSec: number;
  readonly dureeMesuree: {
    readonly source: 'contenu@/corpus/MANIFESTE.json';
    readonly le: '2026-09-26';
  };
  /** Id of the archived video this one replaces, when a remade video enters (REGLES §8 ter). */
  readonly remplace?: string;
  /** Key of the line shown above the poster of this video (a moment of it that the course no longer teaches). */
  readonly avant?: CleCopy;
};

export type Etape = { readonly id: string; readonly type: TypeEtape; readonly ouvrePar: Preuve };

export type ModuleParcours = {
  readonly id: ModuleId;
  /** Former names of the module, for reading old documents; never displayed. */
  readonly alias: readonly string[];
  readonly etat: EtatStructure;
  readonly videos: readonly VideoParcours[];
  readonly etapes: readonly Etape[];
  /** Step kinds whose proof validates the module (REGLES §12, "selon le manifeste"). */
  readonly validation: readonly TypeEtape[];
};

const MESURE = { source: 'contenu@/corpus/MANIFESTE.json', le: '2026-09-26' } as const;

function video(
  cle: number,
  vimeoId: string,
  role: RoleVideo,
  dureeSec: number,
  avant?: CleCopy,
): VideoParcours {
  const base = { cle, vimeoId, role, dureeSec, dureeMesuree: MESURE };
  return avant === undefined ? base : { ...base, avant };
}

/** Builds the chain of one module: each step is opened by the proof of the step before it. */
function chaine(module: ModuleId, types: readonly TypeEtape[], premiere: Preuve): readonly Etape[] {
  return types.map((type, i) => ({
    id: `${module}.${type}`,
    type,
    ouvrePar: i === 0 ? premiere : PREUVE_PRODUITE[types[i - 1] as TypeEtape],
  }));
}

const PROCEDURAL = [
  'video',
  'carte',
  'auto-evaluation',
  'question-libre',
  'test-de-notion',
] as const;
const DECISIONNEL = [...PROCEDURAL, 'compte-rendu'] as const;
/** A module served without its video, which comes later (product decision, module 3). */
const SANS_VIDEO = ['carte', 'auto-evaluation', 'question-libre', 'test-de-notion'] as const;

/** The seven modules. The order of this array is not an authority: `ORDRE` is. */
export const PARCOURS: readonly ModuleParcours[] = [
  {
    id: 'independance-education',
    alias: [],
    etat: 'ouvert',
    videos: [video(1, '1224381885', 'principale', 1132)],
    etapes: chaine('independance-education', PROCEDURAL, 'premiere-visite'),
    validation: PROCEDURAL,
  },
  {
    id: 'parametres-tradingview',
    alias: [],
    etat: 'ouvert',
    // The video shows two averages he no longer uses ; its line says when to skip.
    videos: [
      video(1, '1224254123', 'principale', 2258, 'module.parametres-tradingview.avant-video'),
    ],
    etapes: chaine('parametres-tradingview', PROCEDURAL, 'module-precedent-franchi'),
    validation: PROCEDURAL,
  },
  {
    id: 'prop-firms',
    alias: [],
    etat: 'ouvert',
    // Product decision : the module opens without a video,
    // its written course and the two guides at once. The former video is archived, never served ;
    // it stays listed because the frozen manifest (CONTENU_SHA_02) still carries it and the build
    // gate compares the two (criterion 7). The remade video enters by the replacement
    // procedure of REGLES §8 ter (`remplace: '1136399814'`), its step at the head of the module: a
    // step a member already submitted must then stay open (« une unité terminée sous une version
    // remplacée reste terminée »), which `preuvesDuModule` does not do yet.
    videos: [video(1, '1136399814', 'archivee', 1434)],
    etapes: chaine('prop-firms', SANS_VIDEO, 'module-precedent-franchi'),
    validation: SANS_VIDEO,
  },
  {
    id: 'comprehension-de-marche',
    alias: [],
    etat: 'ouvert',
    videos: [
      video(1, '1224034094', 'principale', 4023),
      video(2, '1217738742', 'satellite', 1497),
      video(3, '1224410356', 'satellite', 2732),
    ],
    etapes: chaine('comprehension-de-marche', DECISIONNEL, 'module-precedent-franchi'),
    validation: DECISIONNEL,
  },
  {
    id: 'analyse-technique-et-gestion',
    alias: [],
    etat: 'ouvert',
    videos: [
      video(1, '1215237065', 'principale', 2664),
      video(2, '1215237066', 'principale', 904),
      video(3, '1224412609', 'satellite', 2894),
      video(4, '1215581743', 'satellite', 3406),
    ],
    etapes: chaine('analyse-technique-et-gestion', DECISIONNEL, 'module-precedent-franchi'),
    validation: DECISIONNEL,
  },
  { id: 'gestion-du-risque', alias: [], etat: 'a-venir', videos: [], etapes: [], validation: [] },
  { id: 'sites-importants', alias: [], etat: 'a-venir', videos: [], etapes: [], validation: [] },
];

/** The order of the path, fixed for everyone. The only authority on order. */
export const ORDRE: readonly ModuleId[] = [
  'independance-education',
  'parametres-tradingview',
  'prop-firms',
  'comprehension-de-marche',
  'analyse-technique-et-gestion',
  'gestion-du-risque',
  'sites-importants',
];

/** Displayed number of a module, computed from `ORDRE` (1-based), never stored. */
export function numeroAffiche(id: ModuleId): number {
  const i = ORDRE.indexOf(id);
  if (i < 0) throw new Error(`module absent de ORDRE : ${id}`);
  return i + 1;
}

/** The module entry of a slug. */
export function moduleParcours(id: ModuleId): ModuleParcours {
  const m = PARCOURS.find((x) => x.id === id);
  if (!m) throw new Error(`module absent de PARCOURS : ${id}`);
  return m;
}

/** Open modules, in the order of the path: the chain. A module to come never enters it (REGLES §12). */
export function chaineOuverte(): readonly ModuleParcours[] {
  return ORDRE.map(moduleParcours).filter((m) => m.etat === 'ouvert');
}

// Opening the next module = adding its id here, and updating the test of the real state (publication.test.ts).
// Nothing else decides what a member can open: every gate reads `PUBLICATION`, its last parameter `p` by default.
export const PUBLIES: readonly ModuleId[] = ['independance-education'];

/** The published modules: a start of `chaineOuverte()`, checked by `publication`. */
export type Publication = ReadonlySet<ModuleId>;

/**
 * The only reader of a published list. Throws at load time on an empty list (module 1 is always
 * published), on a module that is not open in the structure, and on a list that is not a start of
 * `chaineOuverte()` (publishing module 3 without module 2).
 */
export function publication(ids: readonly ModuleId[]): Publication {
  if (ids.length === 0) throw new Error('publication vide : le module 1 est toujours publié');
  const chaine = chaineOuverte();
  ids.forEach((id, i) => {
    if (moduleParcours(id).etat !== 'ouvert')
      throw new Error(`publication : ${id} n'est pas ouvert dans la structure`);
    if (chaine[i]?.id !== id)
      throw new Error(`publication : ${id} n'est pas le module ${i + 1} de la chaîne ouverte`);
  });
  return new Set(ids);
}

export const PUBLICATION: Publication = publication(PUBLIES);

/** The published modules, in the order of the chain. */
export function chainePubliee(p: Publication = PUBLICATION): readonly ModuleParcours[] {
  return chaineOuverte().filter((m) => p.has(m.id));
}
