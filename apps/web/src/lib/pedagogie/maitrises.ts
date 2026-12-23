/**
 * « Tes maîtrises »: the closed list of the eight families, their five tiers, the seven levels and the badges, and
 * `constaterGains`, the gains his own data proves. PURE: no I/O, no clock read (the caller passes `maintenant`).
 * A gain is stored once and never taken back (`formation_gains`, append-only): this module only says what is due.
 * One definition of « acquis »: the check's (`verdictsDuControle`), replayed at each moment it could change, so a gain
 * proved once stays proved even when a notion falls back « à revoir » later.
 * `PALIERS` of etats.ts (the follow-up contract) is not read nor changed here.
 */
import {
  derniereSerieDuTest,
  verdictsDuControle,
  type ObjectifDuControle,
  type QuestionDuTest,
} from './controle';
import { epreuveReussie } from './epreuve/regles';
import { OBJECTIFS } from './objectifs';
import type { ModuleId } from './parcours';
import { PREFIXE_REVISION, type LigneRevision } from './revisions';

/** The version of the rules below, stored with each gain: a rule changed later never rewrites a gain. */
export const VERSION_REGLE = 1;

export type GenreGain = 'palier' | 'niveau' | 'badge';

export const FAMILLES = [
  {
    id: 'le-cadre',
    objectifs: [
      'independance-education.repondre-aux-cinq-questions',
      'independance-education.juger-sur-le-plan',
      'independance-education.rediger-sa-reunion-du-matin',
      'independance-education.distinguer-trading-et-placement',
      'independance-education.situer-son-profil',
      'independance-education.decider-seul',
    ],
  },
  {
    id: 'la-preparation',
    objectifs: [
      'parametres-tradingview.verifier-ses-reglages',
      'parametres-tradingview.composer-sa-liste-de-surveillance',
      'parametres-tradingview.poser-une-alerte',
      'parametres-tradingview.preparer-ses-outils-de-dessin',
    ],
  },
  {
    id: 'le-risque-et-le-compte',
    objectifs: [
      'prop-firms.calculer-la-marge-journaliere',
      'prop-firms.appliquer-la-regle-d-inactivite',
      'prop-firms.classer-les-etapes-du-challenge',
      'prop-firms.classer-simule-et-reel',
      'prop-firms.classer-une-pratique',
      'prop-firms.calculer-ce-qui-te-revient',
      'prop-firms.calculer-le-plancher-de-perte',
    ],
  },
  {
    id: 'la-lecture-du-marche',
    objectifs: [
      'comprehension-de-marche.situer-le-contexte',
      'comprehension-de-marche.lire-la-cloture',
      'comprehension-de-marche.classer-les-poussees',
      'comprehension-de-marche.mesurer-une-correction',
      'comprehension-de-marche.justifier-un-retournement',
    ],
  },
  { id: 'le-biais', objectifs: ['analyse-technique-et-gestion.justifier-son-biais'] },
  { id: 'les-zones-et-l-entree', objectifs: ['analyse-technique-et-gestion.placer-ses-zones'] },
  {
    id: 'le-plan-et-la-gestion',
    objectifs: [
      'analyse-technique-et-gestion.construire-scenario-et-invalidation',
      'analyse-technique-et-gestion.calculer-le-rr',
      'analyse-technique-et-gestion.classer-les-gestes-de-gestion',
    ],
  },
  { id: 'la-correction', objectifs: ['analyse-technique-et-gestion.corriger-sa-lecture'] },
] as const;
export type FamilleId = (typeof FAMILLES)[number]['id'];

/** The five tiers of each family ; only I and II are computed now, III to V are shown « après la formation ». */
export const PALIERS_FAMILLE = [
  { rang: 1, id: 'acquis', calcule: true },
  { rang: 2, id: 'ancre', calcule: true },
  { rang: 3, id: 'applique', calcule: false },
  { rang: 4, id: 'tenu', calcule: false },
  { rang: 5, id: 'defendu', calcule: false },
] as const;
export type RangPalier = (typeof PALIERS_FAMILLE)[number]['rang'];

type Exigence = { readonly famille: FamilleId; readonly palier: RangPalier };
const TOUTES_AU_PALIER_I: readonly Exigence[] = FAMILLES.map((f) => ({ famille: f.id, palier: 1 }));

/** The seven levels ; `exige: null`, shown « après la formation », never computed now. */
export const NIVEAUX: readonly {
  readonly rang: number;
  readonly id: string;
  readonly exige: readonly Exigence[] | null;
}[] = [
  {
    rang: 1,
    id: 'installe',
    exige: [
      { famille: 'le-cadre', palier: 1 },
      { famille: 'la-preparation', palier: 1 },
    ],
  },
  {
    rang: 2,
    id: 'lecteur-de-marche',
    exige: [
      { famille: 'le-cadre', palier: 2 },
      { famille: 'la-preparation', palier: 2 },
      { famille: 'le-risque-et-le-compte', palier: 1 },
      { famille: 'la-lecture-du-marche', palier: 1 },
    ],
  },
  {
    rang: 3,
    id: 'redacteur-de-plans',
    exige: [
      ...TOUTES_AU_PALIER_I,
      { famille: 'le-risque-et-le-compte', palier: 2 },
      { famille: 'la-lecture-du-marche', palier: 2 },
    ],
  },
  { rang: 4, id: 'praticien-du-replay', exige: null },
  { rang: 5, id: 'praticien-en-seance', exige: null },
  { rang: 6, id: 'responsable-de-ses-comptes', exige: null },
  { rang: 7, id: 'independant', exige: null },
];

export const BADGES = [
  'certitude-juste',
  'erreur-localisee',
  'regard-neuf',
  'decide-seul',
] as const;
export type BadgeId = (typeof BADGES)[number];

/** Tier II: each notion right at a review at least this many calendar days (Paris) after tier I. */
export const ANCRE_JOURS = 21;
/** « Certitude juste »: at least this many « Certain » (yes/no questions left out)... */
export const CERTAIN_MIN = 20;
/** ...and, among the last this many of them... */
export const CERTAIN_FENETRE = 20;
/** ...at least this many right. */
export const CERTAIN_JUSTES = 18;
/** « Erreur localisée »: distinct notions. */
export const ERREUR_NOTIONS = 3;
/** « Regard neuf »: questions on a case never seen, right the first time... */
export const REGARD_NEUF_QUESTIONS = 15;
/** ...in at least this many modules. */
export const REGARD_NEUF_MODULES = 3;

export const clePalier = (famille: FamilleId, rang: RangPalier) => `palier:${famille}:${rang}`;
export const cleNiveau = (id: string) => `niveau:${id}`;
export const cleBadge = (id: BadgeId) => `badge:${id}`;

/** An attempt as kept, with its key (the proof names it). */
export type TentativeGain = LigneRevision & { readonly attemptKey: string };

/** One module as the check reads it: the objectives its served cards carry, the servable items of its test. */
export type ModuleDuControle = {
  readonly module: ModuleId;
  readonly objectifs: readonly ObjectifDuControle[];
  readonly questionsDuTest: readonly QuestionDuTest[];
  /** His last passage of the exam (epreuve/suivi.ts) ; absent, he never began one, and nothing is asked of him by it. */
  readonly epreuve?: {
    /** The hour of its first act: before it, the exam asked nothing of him. */
    readonly depuis: Date;
    readonly gestes: ReadonlyMap<string, Date | null>;
    readonly badge: { readonly le: Date; readonly evenements: readonly string[] } | null;
  };
};

/** The badge of the exam, by module. */
const BADGE_DE_L_EPREUVE: Partial<Record<ModuleId, BadgeId>> = {
  'independance-education': 'decide-seul',
};

export type DonneesMaitrises = {
  readonly modules: readonly ModuleDuControle[];
  readonly tentatives: readonly TentativeGain[];
  /** `cleEcrite` of each free answer he sent, and the key of each card he has done, with the server's hour it was stored. */
  readonly ecrits: ReadonlyMap<string, Date>;
  /** His `erreur_expliquee` events: the row id and the attempt it explains. */
  readonly erreursExpliquees: readonly { readonly id: string; readonly attemptKey: string }[];
  /** The gains already stored (key and hour): a level is computed over their tiers and the recomputed ones. */
  readonly gardes?: readonly { readonly cle: string; readonly gagneLe: Date }[];
};

/** Short JSON: the ids that prove a gain, never a text of his. */
export type PreuveGain = {
  readonly tentatives?: readonly string[];
  readonly evenements?: readonly string[];
  readonly gains?: readonly string[];
};

export type Gain = {
  readonly genre: GenreGain;
  readonly cle: string;
  /** The server's hour of the answer (or the text) that completed the proof. */
  readonly gagneLe: Date;
  readonly preuve: PreuveGain;
  readonly versionRegle: number;
};

const parDate = (a: LigneRevision, b: LigneRevision) =>
  a.le.getTime() - b.le.getTime() || a.ordre - b.ordre;

const JOUR_PARIS = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
/** The calendar day of an instant in Paris, as a day number (a review on day 21 counts whatever its hour). */
export function jourParis(d: Date): number {
  const [a, m, j] = JOUR_PARIS.format(d).split('-').map(Number);
  return Date.UTC(a!, m! - 1, j!) / 86_400_000;
}
export const joursEntre = (de: Date, a: Date) => jourParis(a) - jourParis(de);

const moduleDe = (notionId: string) => notionId.split('.')[0]!;
const compte = (t: LigneRevision) => !t.binaire;
const sansDeviner = (t: LigneRevision) => t.reussie && t.certitude !== 'devine';

type Instant = {
  readonly le: Date;
  readonly acquis: ReadonlySet<string>;
  readonly serie: readonly TentativeGain[];
};

/**
 * The check of one module replayed at each moment its verdict can turn « acquis »: the end of each test series and the
 * hour of each text sent or card done. A review missed only takes away, so it is read inside the verdict, never as a moment.
 */
function chronologie(
  m: ModuleDuControle,
  tentatives: readonly TentativeGain[],
  ecrits: ReadonlyMap<string, Date>,
): readonly Instant[] {
  const lignes = tentatives.filter((t) => moduleDe(t.notionId) === m.module);
  const items = new Set(m.questionsDuTest.map((q) => q.id));
  const moments = new Set<number>();
  for (const l of lignes)
    if (items.has(l.itemId) && !l.seriesId.startsWith(PREFIXE_REVISION))
      moments.add(l.le.getTime());
  for (const d of ecrits.values()) moments.add(d.getTime());
  for (const d of m.epreuve?.gestes.values() ?? []) if (d) moments.add(d.getTime());
  if (m.epreuve?.badge) moments.add(m.epreuve.badge.le.getTime());
  return [...moments]
    .sort((a, b) => a - b)
    .map((t) => {
      const jusque = lignes.filter((l) => l.le.getTime() <= t);
      const ecritsA = new Set([...ecrits].filter(([, d]) => d.getTime() <= t).map(([k]) => k));
      const verdicts = verdictsDuControle({
        objectifs: m.objectifs,
        questionsDuTest: m.questionsDuTest,
        lignes: jusque,
        ecrits: ecritsA,
        // A gesture counts from the hour it was proven ; before the first act of his exam, nothing was asked of him by it.
        gestes: new Map(
          m.epreuve && m.epreuve.depuis.getTime() <= t
            ? [...m.epreuve.gestes].map(([o, d]) => [o, d !== null && d.getTime() <= t])
            : [],
        ),
      });
      return {
        le: new Date(t),
        acquis: new Set(verdicts.filter((v) => v.etat === 'acquis').map((v) => v.id)),
        serie: derniereSerieDuTest(m.questionsDuTest, jusque) as readonly TentativeGain[],
      };
    });
}

const notionsDe = (objectifs: readonly string[]) =>
  new Set(OBJECTIFS.filter((o) => objectifs.includes(o.id)).flatMap((o) => o.notions));

const gain = (genre: GenreGain, cle: string, gagneLe: Date, preuve: PreuveGain): Gain => ({
  genre,
  cle,
  gagneLe,
  preuve,
  versionRegle: VERSION_REGLE,
});

/**
 * The fifteen answers that prove « Regard neuf » among the first ones: the first of each module (they meet the threshold
 * of modules, the last answer included), then the earliest others, in the order he gave them.
 */
function lesQuinze(jusque: readonly TentativeGain[]): readonly TentativeGain[] {
  const premieres = new Map<string, TentativeGain>();
  for (const t of jusque)
    if (!premieres.has(moduleDe(t.notionId))) premieres.set(moduleDe(t.notionId), t);
  const choisies = new Set(premieres.values());
  for (const t of jusque) {
    if (choisies.size >= REGARD_NEUF_QUESTIONS) break;
    choisies.add(t);
  }
  return jusque.filter((t) => choisies.has(t));
}

/** PURE: every gain his data proves at `maintenant`, each once, in the order they were won. */
export function constaterGains(donnees: DonneesMaitrises, maintenant: Date): readonly Gain[] {
  const fin = maintenant.getTime();
  const tentatives = donnees.tentatives.filter((t) => t.le.getTime() <= fin).sort(parDate);
  const ecrits = new Map([...donnees.ecrits].filter(([, d]) => d.getTime() <= fin));
  const chronos = new Map(
    donnees.modules.map((m) => [m.module as string, chronologie(m, tentatives, ecrits)]),
  );
  const gains: Gain[] = [];

  // Tiers I and II of each family. A family asks for the objectives his served cards carry, and for no other: one the course no
  // longer teaches could be proven by nobody, and it held its family, then the first level and every one after it.
  for (const f of FAMILLES) {
    const leModule = moduleDe(f.objectifs[0]);
    const servis = donnees.modules.find((m) => m.module === leModule)?.objectifs ?? [];
    const demandes = f.objectifs.filter((o) => servis.some((s) => s.id === o));
    if (demandes.length === 0) continue;
    const notions = notionsDe(demandes);
    const i = (chronos.get(leModule) ?? []).find((x) => demandes.every((o) => x.acquis.has(o)));
    if (!i) continue;
    gains.push(
      gain('palier', clePalier(f.id, 1), i.le, {
        tentatives: i.serie.filter((t) => notions.has(t.notionId)).map((t) => t.attemptKey),
      }),
    );
    const rappels = [...notions].map((n) =>
      tentatives.find(
        (t) =>
          t.notionId === n &&
          t.seriesId.startsWith(PREFIXE_REVISION) &&
          compte(t) &&
          sansDeviner(t) &&
          joursEntre(i.le, t.le) >= ANCRE_JOURS,
      ),
    );
    if (rappels.length === 0 || rappels.some((r) => r === undefined)) continue;
    const prouves = rappels as TentativeGain[];
    const le = new Date(Math.max(...prouves.map((t) => t.le.getTime())));
    gains.push(
      gain('palier', clePalier(f.id, 2), le, { tentatives: prouves.map((t) => t.attemptKey) }),
    );
  }

  // Levels: each one from the tiers above, never won apart ; over the tiers recomputed AND the tiers stored, so a level
  // earned is written even when one of its tiers no longer recomputes (a stored tier keeps its stored hour).
  const parCle = new Map<string, { readonly cle: string; readonly gagneLe: Date }>(
    gains.map((g) => [g.cle, g]),
  );
  for (const g of donnees.gardes ?? [])
    if (g.cle.startsWith('palier:') && g.gagneLe.getTime() <= fin) parCle.set(g.cle, g);
  for (const n of NIVEAUX) {
    if (!n.exige) continue;
    const exiges = n.exige.map((e) => parCle.get(clePalier(e.famille, e.palier)));
    if (exiges.some((g) => g === undefined)) continue;
    const tous = exiges as { readonly cle: string; readonly gagneLe: Date }[];
    const le = new Date(Math.max(...tous.map((g) => g.gagneLe.getTime())));
    gains.push(gain('niveau', cleNiveau(n.id), le, { gains: tous.map((g) => g.cle) }));
  }

  // « Certitude juste »: the first moment his last « Certain » (yes/no left out) were right often enough.
  const certains = tentatives.filter((t) => t.certitude === 'certain' && compte(t));
  for (let k = CERTAIN_MIN; k <= certains.length; k++) {
    const fenetre = certains.slice(Math.max(0, k - CERTAIN_FENETRE), k);
    if (fenetre.filter((t) => t.reussie).length < CERTAIN_JUSTES) continue;
    gains.push(
      gain('badge', cleBadge('certitude-juste'), certains[k - 1]!.le, {
        tentatives: fenetre.map((t) => t.attemptKey),
      }),
    );
    break;
  }

  // « Erreur localisée »: a wrong answer he explained, then its notion « acquis » again at the check, after it.
  const parTentative = new Map(tentatives.map((t) => [t.attemptKey, t]));
  const retrouvees = new Map<string, { le: Date; tentative: string; evenement: string }>();
  for (const e of donnees.erreursExpliquees) {
    const t = parTentative.get(e.attemptKey);
    if (!t || t.reussie || !compte(t)) continue;
    const m = donnees.modules.find((x) => x.module === moduleDe(t.notionId));
    const porteurs = (m?.objectifs ?? [])
      .filter((o) => o.notions.includes(t.notionId))
      .map((o) => o.id);
    const apres = (chronos.get(moduleDe(t.notionId)) ?? []).find(
      (x) => x.le.getTime() > t.le.getTime() && porteurs.some((o) => x.acquis.has(o)),
    );
    if (!apres) continue;
    const deja = retrouvees.get(t.notionId);
    if (!deja || apres.le.getTime() < deja.le.getTime())
      retrouvees.set(t.notionId, { le: apres.le, tentative: t.attemptKey, evenement: e.id });
  }
  const localisees = [...retrouvees.values()].sort((a, b) => a.le.getTime() - b.le.getTime());
  if (localisees.length >= ERREUR_NOTIONS) {
    const trois = localisees.slice(0, ERREUR_NOTIONS);
    gains.push(
      gain('badge', cleBadge('erreur-localisee'), trois.at(-1)!.le, {
        tentatives: trois.map((x) => x.tentative),
        evenements: trois.map((x) => x.evenement),
      }),
    );
  }

  // « Regard neuf »: a case never seen, right the first time he met that question, without « Je devine ».
  const vues = new Set<string>();
  const neuves: TentativeGain[] = [];
  for (const t of tentatives) {
    if (vues.has(t.itemId)) continue;
    vues.add(t.itemId);
    if (t.contexteNeuf && compte(t) && sansDeviner(t)) neuves.push(t);
  }
  for (let k = REGARD_NEUF_QUESTIONS; k <= neuves.length; k++) {
    const jusque = neuves.slice(0, k);
    if (new Set(jusque.map((t) => moduleDe(t.notionId))).size < REGARD_NEUF_MODULES) continue;
    gains.push(
      gain('badge', cleBadge('regard-neuf'), neuves[k - 1]!.le, {
        tentatives: lesQuinze(jusque).map((t) => t.attemptKey),
      }),
    );
    break;
  }

  // The badge of an exam: its morning, its instant and where he filed the trade, and its objectives but one, at its last act.
  for (const m of donnees.modules) {
    const id = BADGE_DE_L_EPREUVE[m.module];
    const b = m.epreuve?.badge;
    if (!id || !b || b.le.getTime() > fin) continue;
    const alors = (chronos.get(m.module) ?? []).find((x) => x.le.getTime() === b.le.getTime());
    const tenus = { matin: true, instant: true, case: true, cherche: true } as const;
    if (alors && epreuveReussie(tenus, alors.acquis.size, m.objectifs.length))
      gains.push(gain('badge', cleBadge(id), b.le, { evenements: b.evenements }));
  }

  return gains.sort((a, b) => a.gagneLe.getTime() - b.gagneLe.getTime());
}
