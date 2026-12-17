import 'server-only';

import { cache } from 'react';

import { db } from '@/lib/db';

import { JOURS_ABSENCE_RETOUR } from './constants';
import {
  etapeOuverte,
  etatModule,
  palierAtteint,
  preuvesDuModule,
  seanceOuverte,
  type ActesModule,
  type PalierId,
} from './etats';
import { CLE_ENTREE, cleCarte, cleSeance } from './evenements';
import {
  chaineOuverte,
  chainePubliee,
  moduleParcours,
  MODULES,
  ORDRE,
  PUBLICATION,
  TYPES_ETAPE,
  type ModuleId,
  type Publication,
  type TypeEtape,
} from './parcours';
import { MS_PAR_JOUR } from './seuils';

/**
 * The member's facts read by the formation pages (suite v3, phase 06): ONE read of the step
 * completions per page ; the entry page also reads the refusal of the adaptation, one row.
 *
 * contrat : `app/(pedagogie)/formation/actions.ts` (phase 06) records each step's light proof as a
 * `LearningEvent` of kind `unite_completee` on the step key `<module>.<type>` (parcours.ts `chaine`) ;
 * etats.ts (`ActesModule`, `preuvesDuModule`, `etatModule`, `palierAtteint`) computes every state from
 * these facts at read time: nothing is stored here, no percentage, no date. `refuserAdaptationAction`
 * (same file, E14 then A1: one action for both of his choices, named for the first) upserts, among them,
 * `FormationPreference.adaptationRefused` (`formation_preferences`, `adaptation_refused`, default false).
 *
 * Written suppositions: the video counts as validated only through its completion (the facade has no
 * SDK, so no "seen in full" exists in 06, and the declaration completes the step only on a right
 * answer) ; the deposited replay reports are the completions of `compte-rendu` steps, one per module.
 */
export type FaitsMembre = {
  readonly actes: Readonly<Partial<Record<ModuleId, ActesModule>>>;
  readonly comptesRendusDeposes: number;
  /**
   * The member touched « Commencer » on the entry screen (L1b, step 4): the entry seen is the one
   * `unite_deverrouillee` row of the journal (`CLE_ENTREE`). Until it exists, every step is closed.
   */
  readonly entreeVue: boolean;
  /**
   * The sub-units the member completed (L1b, step 6): the three-part keys of his completions, one
   * card `<module>.carte.<carte>` or one video `<module>.video.<rang>`. Never a step: a step counts
   * by its own key only (`lireCleEtape`).
   */
  readonly sousUnites: ReadonlySet<string>;
};

/** A sub-unit key: `<module>.carte.<carte>` or `<module>.video.<rang>`, its module in the closed list. */
function estSousUnite(unitKey: string): boolean {
  const [module, nature, nom, ...reste] = unitKey.split('.');
  return (
    reste.length === 0 &&
    !!nom &&
    (nature === 'carte' || nature === 'video') &&
    (MODULES as readonly string[]).includes(module ?? '')
  );
}

/** Reads a step key `<module>.<type>` ; null for any key outside the two closed lists. */
export function lireCleEtape(
  unitKey: string | null,
): { readonly module: ModuleId; readonly type: TypeEtape } | null {
  if (!unitKey) return null;
  const parties = unitKey.split('.');
  if (parties.length !== 2) return null;
  const [module, type] = parties as [string, string];
  if (!(MODULES as readonly string[]).includes(module)) return null;
  if (!(TYPES_ETAPE as readonly string[]).includes(type)) return null;
  return { module: module as ModuleId, type: type as TypeEtape };
}

/**
 * The keys of the returns on his sentence the journal's contract accepts (`clesDesSeances`: an open module after the
 * first), each with the module it opens ; any other key ending in `.seance` reads as nothing.
 */
const MODULE_DE_LA_SEANCE: ReadonlyMap<string, ModuleId> = new Map(
  chaineOuverte()
    .slice(1)
    .map((m) => [cleSeance(m.id), m.id] as const),
);

/** Builds the facts from the step keys of the completions: each step counts once. */
export function faitsDepuisCles(cles: readonly (string | null)[], entreeVue = false): FaitsMembre {
  const soumis = new Map<ModuleId, Set<TypeEtape>>();
  let comptesRendusDeposes = 0;
  const sousUnites = new Set<string>();
  const seances = new Set<ModuleId>();
  for (const cle of cles) {
    if (cle && estSousUnite(cle)) sousUnites.add(cle);
    const seance = cle ? MODULE_DE_LA_SEANCE.get(cle) : undefined;
    if (seance) seances.add(seance);
    const etape = lireCleEtape(cle);
    if (!etape) continue;
    const types = soumis.get(etape.module) ?? new Set<TypeEtape>();
    if (types.has(etape.type)) continue;
    types.add(etape.type);
    soumis.set(etape.module, types);
    if (etape.type === 'compte-rendu') comptesRendusDeposes++;
  }
  const actes: Partial<Record<ModuleId, ActesModule>> = {};
  for (const [module, types] of soumis)
    actes[module] = { soumis: types, videoValidee: types.has('video') };
  // His return on his sentence: a module with only its return stored has no step submitted yet.
  for (const idModule of seances)
    actes[idModule] = {
      ...(actes[idModule] ?? { soumis: new Set<TypeEtape>(), videoValidee: false }),
      seanceRangee: true,
    };
  return { actes, comptesRendusDeposes, entreeVue, sousUnites };
}

/** One group of the member's journal: a kind and a unit key, with the server times of its writes. */
export type LigneJournal = {
  readonly kind: string;
  readonly unitKey: string | null;
  /** Server time of the FIRST write of the group (L1b, step 8): the date of entry is read here. */
  readonly premier: Date;
  /** Server time of the last write of the group: the activity the return reads. */
  readonly dernier: Date;
};

/**
 * The member's journal, read ONCE as one row per (kind, unit key) with the server times of its first
 * and last write (L1b, L1B-DECISION Q3): bounded by the content, never by the activity, so five
 * hundred sends of one step are one row. The one read every reader of "where the member is" starts
 * from: the facts below, the step guard of the actions, `ouEnEst`.
 */
export async function lireJournal(userId: string): Promise<readonly LigneJournal[]> {
  const groupes = await db.learningEvent.groupBy({
    by: ['kind', 'unitKey'],
    where: { userId },
    _min: { recordedAt: true },
    _max: { recordedAt: true },
  });
  return groupes.map((g) => ({
    kind: g.kind,
    unitKey: g.unitKey,
    premier: g._min.recordedAt!,
    dernier: g._max.recordedAt!,
  }));
}

/**
 * The group of the entry seen: `unite_deverrouillee` on `CLE_ENTREE` (L1b, step 4), one at most, the
 * journal being grouped by kind and key. Rule of the contract (L1b, step 8): the date of entry of a
 * member is the `premier` of this group ; a second Commencer ten days later writes a second row of the
 * same group and never moves it.
 */
function groupeEntree(journal: readonly LigneJournal[]): LigneJournal | undefined {
  const entrees = journal.filter(
    (l) => l.kind === 'unite_deverrouillee' && l.unitKey === CLE_ENTREE,
  );
  return entrees[0];
}

/** The facts of a journal, pure: the step keys of its completions, and the entry seen. */
export function faitsDepuisJournal(journal: readonly LigneJournal[]): FaitsMembre {
  return faitsDepuisCles(
    journal.filter((l) => l.kind === 'unite_completee').map((l) => l.unitKey),
    groupeEntree(journal) !== undefined,
  );
}

/** The facts of one member: the only read of his steps a formation page makes. */
export async function faitsDuMembre(userId: string): Promise<FaitsMembre> {
  const journal = await lireJournal(userId);
  return faitsDepuisJournal(journal);
}

/**
 * Everything "where the member is" reads (L1b, step 8): the journal, and the two dates of activity
 * it does not carry. An answer `avant` and a pre-question write no event, a failed test writes only
 * attempts: the return must see them too.
 */
export type Lu = {
  readonly journal: readonly LigneJournal[];
  /** Server clock of his last free answer: `createdAt`, never `updatedAt` (it moves when the AI answers). */
  readonly derniereReponse: Date | null;
  /** Server clock of his last attempt: `answeredAt`. */
  readonly derniereTentative: Date | null;
};

/** The two dates of activity the journal does not carry: two aggregates, one row each. */
export async function lireActivite(
  userId: string,
): Promise<Pick<Lu, 'derniereReponse' | 'derniereTentative'>> {
  const [reponses, tentatives] = await Promise.all([
    db.formationFreeAnswer.aggregate({ where: { userId }, _max: { createdAt: true } }),
    db.learningQuizAttempt.aggregate({ where: { userId }, _max: { answeredAt: true } }),
  ]);
  return {
    derniereReponse: reponses._max.createdAt ?? null,
    derniereTentative: tentatives._max.answeredAt ?? null,
  };
}

/** The three reads of `ouEnEst`, in parallel and bounded: the grouped journal, two aggregates.
 * Memoized per request (React cache): the formation home and the block of the shell read the base
 * once per page load (L3-bis, review of L2 and L3, MINEUR 8).
 */
export const lireOuEnEst = cache(async (userId: string): Promise<Lu> => {
  const [journal, activite] = await Promise.all([lireJournal(userId), lireActivite(userId)]);
  return { journal, ...activite };
});

/** The cards a module page serves, by name, in their order (`cartesServies`). */
export type CartesDuModule = { readonly module: ModuleId; readonly noms: readonly string[] };

/** Where the member is: what a screen reads to build "Reprendre" itself. */
export type OuEnEst = {
  readonly entreeVue: boolean;
  /** Server time of the first write of the entry seen, or null. */
  readonly entreeLe: Date | null;
  readonly module: ModuleId | null;
  readonly etape: TypeEtape | null;
  readonly carte: string | null;
  readonly palier: PalierId | null;
  readonly retour: boolean;
  /**
   * Product decision: `module` waits for his return on the sentence « si... alors » of the
   * module before (`seanceOuverte`), so no step of it is open yet (`etape` is null). Never `retour`: that name is the
   * return after an absence.
   */
  readonly seance: boolean;
  /**
   * The first module of the structure, not published, whose return is due (`seanceOuverte`): the module the
   * member waits for, under which his return on his sentence can already be stored ; null otherwise. Absent
   * (an object built before this field) reads as null.
   */
  readonly retourAttendu?: ModuleId | null;
};

/**
 * The last thing he did, server time: the last write of the journal, the last free answer, the last attempt ; null when
 * he never did anything. Read by the return below and by the owner's view before a call.
 */
export function derniereActivite(lu: Lu): Date | null {
  const dates = [lu.derniereReponse, lu.derniereTentative, ...lu.journal.map((l) => l.dernier)];
  // Math.max of nothing is -Infinity: no activity at all is never a return.
  const derniere = Math.max(...dates.flatMap((d) => (d ? [d.getTime()] : [])));
  return Number.isFinite(derniere) ? new Date(derniere) : null;
}

const AUCUN_ACTE: ActesModule = { soumis: new Set(), videoValidee: false };

/**
 * The first step of the PUBLISHED chain open and not submitted, with its module ; or the first published module
 * whose return on his sentence is due, before any of its steps ; null when all is done, and after
 * the last published module.
 */
function premiereEtapeOuverte(
  actes: FaitsMembre['actes'],
  p: Publication = PUBLICATION,
): {
  readonly module: ModuleId;
  readonly etape: TypeEtape | null;
  readonly seance: boolean;
} | null {
  for (const m of chainePubliee(p)) {
    if (seanceOuverte(m.id, actes)) return { module: m.id, etape: null, seance: true };
    const preuves = preuvesDuModule(m.id, actes, p);
    const e = m.etapes.find((x) => etapeOuverte(x, preuves) && !actes[m.id]?.soumis.has(x.type));
    if (e) return { module: m.id, etape: e.type, seance: false };
  }
  return null;
}

/**
 * Where the member is (L1b, L1B-DECISION Q3), PURE: no base, no clock of its own (`maintenant` comes
 * in). The module is the first of the chain with a step open and not submitted (`preuvesDuModule`,
 * `etapeOuverte`), null when all is done ; the card, only when the page passes the cards it serves for
 * THIS module and the step is `carte`: the first one not done. The tier is `palierAtteint`. The return
 * is a boolean against `JOURS_ABSENCE_RETOUR` (REGLES section 12), read on the last activity: the last
 * write of the journal, the last free answer, the last attempt ; false with no activity at all.
 * Never a duration, never an address. `p`, the publication (parcours.ts), is never passed by the
 * production code: tests pass it to check a state other than the real one.
 */
export function ouEnEst(
  lu: Lu,
  maintenant: Date,
  cartes?: CartesDuModule,
  p: Publication = PUBLICATION,
): OuEnEst {
  const faits = faitsDepuisJournal(lu.journal);
  const ici = premiereEtapeOuverte(faits.actes, p);
  const carte =
    ici?.etape === 'carte' && cartes?.module === ici.module
      ? (cartes.noms.find((nom) => !faits.sousUnites.has(cleCarte(ici.module, nom))) ?? null)
      : null;
  // Every module of ORDRE: a module to come has no state (null) and reaches no tier.
  const etats = Object.fromEntries(
    ORDRE.map((id) => [id, etatModule(moduleParcours(id), faits.actes[id] ?? AUCUN_ACTE)]),
  );
  const derniere = derniereActivite(lu);
  const prochain = chaineOuverte()[p.size];
  return {
    entreeVue: faits.entreeVue,
    entreeLe: groupeEntree(lu.journal)?.premier ?? null,
    module: ici?.module ?? null,
    etape: ici?.etape ?? null,
    carte,
    palier: palierAtteint(etats, faits.comptesRendusDeposes),
    retour:
      derniere !== null &&
      maintenant.getTime() - derniere.getTime() >= JOURS_ABSENCE_RETOUR * MS_PAR_JOUR,
    seance: ici?.seance ?? false,
    // The module that follows the publication, and only it (fiche 2, 10 b): a module further on never waits for a return.
    retourAttendu:
      prochain !== undefined && seanceOuverte(prochain.id, faits.actes) ? prochain.id : null,
  };
}

/**
 * Whether the member refused the adaptation (REGLES §6, E14). No row is the default: `false`, the
 * same fallback as an absent profile. In 06 nothing is adapted either way: the value is shown back to
 * the member, never used to choose a card.
 */
export async function refusAdaptationDe(userId: string): Promise<boolean> {
  const ligne = await db.formationPreference.findUnique({
    where: { userId },
    select: { adaptationRefused: true },
  });
  return ligne?.adaptationRefused ?? false;
}
