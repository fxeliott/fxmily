/**
 * States of the learning path, computed at read time and never stored (suite v3, phase 03, U3).
 *
 * contrat : REGLES §12 (two ways, one chain, computed tiers), §6 (never "acquired" on a single
 * right answer ; to review at 2 failures out of the last 3), §8 ter (Paliers, Progression),
 * §8 quinquies ③ (spaced recall), D15, D16, D17.
 *
 * Pure functions: no I/O, no clock read (a date comes in as an argument), no stored percentage.
 * The accompaniment never decides a state, a tier or an unlock: only these functions do.
 */
import { revientLe, type Calendrier } from './calendrier';
import {
  CYCLES_A_REVOIR_ELIOTT,
  ECHECS_A_REVOIR,
  FENETRE_TENTATIVES,
  LARGEUR_MIN,
  PART_DEVERROUILLAGE,
  PART_VUE_ENTIERE,
} from './seuils';
import {
  chaineOuverte,
  moduleParcours,
  PREUVE_PRODUITE,
  PUBLICATION,
  type Etape,
  type ModuleId,
  type ModuleParcours,
  type Preuve,
  type Publication,
  type TypeEtape,
} from './parcours';

// ---------------------------------------------------------------------------------------------
// Modules

/** State of an open module for a member (REGLES §12). */
export const ETATS_MODULE = ['a-faire', 'en-cours', 'depose', 'valide'] as const;
export type EtatModule = (typeof ETATS_MODULE)[number];

/** What a member has done on one module, as recorded facts. */
export type ActesModule = {
  /** Step kinds whose light proof the member produced (it opened the next step). */
  readonly soumis: ReadonlySet<TypeEtape>;
  /** Video seen in full, or declared seen with one notion question answered right (REGLES §12). */
  readonly videoValidee: boolean;
  /**
   * Product decision: his return on the sentence « si... alors » of the module before is
   * stored (`<module>.seance`, evenements.ts). Absent reads as not stored.
   */
  readonly seanceRangee?: boolean;
};

/**
 * State of a module. `null` for a module to come: it is not in the chain and has no state.
 * valid: every kind of the module's `validation` holds (the video by its stricter rule) ;
 * deposited: every step submitted, validation still missing something ; to do: nothing submitted.
 */
export function etatModule(module: ModuleParcours, actes: ActesModule): EtatModule | null {
  if (module.etat !== 'ouvert') return null;
  const tient = (t: TypeEtape) => (t === 'video' ? actes.videoValidee : actes.soumis.has(t));
  if (module.validation.length > 0 && module.validation.every(tient)) return 'valide';
  if (actes.soumis.size === 0) return 'a-faire';
  if (module.etapes.every((e) => actes.soumis.has(e.type))) return 'depose';
  return 'en-cours';
}

/**
 * The proof `module-precedent-franchi` (parcours.ts): the first step of an open module opens when the
 * LAST step of the open module before it (in ORDRE) was submitted. A light proof, like every other
 * one: the previous module does not have to be validated, and nothing waits for Eliott (D15).
 * A module not published (`p`, the single source of parcours.ts) is never open, whatever the member did.
 */
export function moduleOuvert(
  id: ModuleId,
  actes: Readonly<Partial<Record<ModuleId, ActesModule>>>,
  p: Publication = PUBLICATION,
): boolean {
  return p.has(id) && ouvertDansLaStructure(id, actes);
}

/**
 * The rule of `moduleOuvert` on the structure alone, published or not: read by `seanceOuverte`, which
 * stays structural (his return is stored under the key of the module it opens, evenements.ts).
 */
function ouvertDansLaStructure(
  id: ModuleId,
  actes: Readonly<Partial<Record<ModuleId, ActesModule>>>,
): boolean {
  const chaine = chaineOuverte();
  const i = chaine.findIndex((m) => m.id === id);
  if (i < 0) return false;
  if (i === 0) return true;
  const precedent = chaine[i - 1]!;
  const derniere = precedent.etapes[precedent.etapes.length - 1];
  return derniere !== undefined && (actes[precedent.id]?.soumis.has(derniere.type) ?? false);
}

/**
 * Product decision: a module after the first opens by his return
 * on the sentence « si... alors » of the module before, one line or « pas encore tradé », before every other step.
 * Passed: the first module of the chain (no sentence before it), a return stored, or a module already begun (a step
 * submitted before this gate existed keeps its steps open: a unit done stays done, as `parcours.ts` says of a replaced
 * version). A light proof produced by the member, never a judgement (D15): no line is refused for what it says.
 */
export function seancePassee(
  id: ModuleId,
  actes: Readonly<Partial<Record<ModuleId, ActesModule>>>,
): boolean {
  if (chaineOuverte().findIndex((m) => m.id === id) <= 0) return true;
  const a = actes[id];
  return (a?.seanceRangee ?? false) || (a?.soumis.size ?? 0) > 0;
}

/**
 * His return is due: the module is open in the structure (the module before ended), published or not,
 * and the return not passed.
 */
export function seanceOuverte(
  id: ModuleId,
  actes: Readonly<Partial<Record<ModuleId, ActesModule>>>,
): boolean {
  return ouvertDansLaStructure(id, actes) && !seancePassee(id, actes);
}

/** Share of a video that opens the next step (REGLES §8 ter, Progression). */
export function lectureOuvre(vuSec: number, dureeSec: number): boolean {
  return dureeSec > 0 && vuSec >= PART_DEVERROUILLAGE * dureeSec;
}

/** "Seen in full", shown to Eliott only (REGLES §8 ter, Progression). */
export function vueEntiere(vuSec: number, dureeSec: number): boolean {
  return dureeSec > 0 && vuSec >= PART_VUE_ENTIERE * dureeSec;
}

// ---------------------------------------------------------------------------------------------
// Notions

/** State of a notion for a member, from his attempts at "Vérifie ce que tu sais faire". */
export const ETATS_NOTION = ['non-travaillee', 'en-cours', 'acquise', 'a-revoir'] as const;
export type EtatNotion = (typeof ETATS_NOTION)[number];

/** One attempt on one item of a notion test. */
/**
 * How sure he said he was before seeing the correction (K2C): a closed list, the database holds the same one. Read by
 * the reviews and the owner's view before a call (`avant-appel.ts`): the states of a notion (acquired, in progress, to
 * review) never read it.
 */
export const CERTITUDES = ['devine', 'plutot', 'certain'] as const;
export type Certitude = (typeof CERTITUDES)[number];

export type Tentative = {
  readonly itemId: string;
  readonly reussie: boolean;
  /** A yes/no item: its right answer is found by chance one time out of two. It never counts. */
  readonly binaire: boolean;
  /** The item shows a chart or a case the member has never seen (transfer, not recall). */
  readonly contexteNeuf: boolean;
  readonly le: Date;
  /**
   * Position of the attempt in the member's sequence (its rank inside one submission at least): the
   * tie-breaker when several attempts share one timestamp, so the state never depends on the order
   * in which a caller happens to pass them.
   */
  readonly ordre: number;
  /** Absent on the rows written before the certitude, or sent without it: never a reason to lose an answer. */
  readonly certitude?: Certitude;
};

const parDate = (t: readonly Tentative[]) =>
  [...t].sort((a, b) => a.le.getTime() - b.le.getTime() || a.ordre - b.ordre);

/** Run of right answers at the end of the (dated, non yes/no) attempts. */
function serieFinale(t: readonly Tentative[]): readonly Tentative[] {
  let i = t.length;
  while (i > 0 && t[i - 1]!.reussie) i--;
  return t.slice(i);
}

/**
 * Rule without memory: the state that the attempts alone give. The failures are counted on the last
 * FENETRE_TENTATIVES attempts or on all of them when there are fewer: E,E is already "to review",
 * so a right answer after it (E,E,R) never makes the state worse.
 */
function etatBrut(t: readonly Tentative[]): EtatNotion {
  if (t.slice(-FENETRE_TENTATIVES).filter((x) => !x.reussie).length >= ECHECS_A_REVOIR)
    return 'a-revoir';
  const courante = serieFinale(t);
  if (
    courante.length >= LARGEUR_MIN &&
    new Set(courante.map((x) => x.itemId)).size >= LARGEUR_MIN &&
    courante.some((x) => x.contexteNeuf)
  )
    return 'acquise';
  return 'en-cours';
}

/**
 * State of a notion. Yes/no items never count. "acquired": the run of right answers that ends the
 * history covers LARGEUR_MIN distinct items, one of them at least in a new context ; "to review":
 * ECHECS_A_REVOIR failures among the last FENETRE_TENTATIVES attempts (or fewer, when fewer exist),
 * or a failure right after an acquisition (mastery is temporary: a missed recall brings the notion
 * back) ; otherwise in progress. Attempts are read by date, then by `ordre`.
 */
export function etatNotion(tentatives: readonly Tentative[]): EtatNotion {
  if (tentatives.length === 0) return 'non-travaillee';
  const t = parDate(tentatives).filter((x) => !x.binaire);
  if (t.length === 0) return 'en-cours';
  const e = etatBrut(t);
  if (
    e === 'en-cours' &&
    !t[t.length - 1]!.reussie &&
    t.length > 1 &&
    etatBrut(t.slice(0, -1)) === 'acquise'
  )
    return 'a-revoir';
  return e;
}

/**
 * True when the notion entered "to review" CYCLES_A_REVOIR_ELIOTT times in a row without being
 * acquired in between: it then shows in Eliott's view. The app never re-routes the member by itself.
 */
export function signalerAEliott(tentatives: readonly Tentative[]): boolean {
  const t = parDate(tentatives);
  let cycles = 0;
  let avant: EtatNotion = 'non-travaillee';
  for (let i = 1; i <= t.length; i++) {
    const e = etatNotion(t.slice(0, i));
    if (e === 'acquise') cycles = 0;
    else if (e === 'a-revoir' && avant !== 'a-revoir') cycles++;
    avant = e;
  }
  return cycles >= CYCLES_A_REVOIR_ELIOTT;
}

/** Date at which the current run of right answers first made the notion acquired, or null. */
export function acquiseLe(tentatives: readonly Tentative[]): Date | null {
  const t = parDate(tentatives).filter((x) => !x.binaire);
  if (etatNotion(t) !== 'acquise') return null;
  const serie = serieFinale(t);
  const debut = t.length - serie.length;
  for (let i = debut + 1; i <= t.length; i++)
    if (etatBrut(t.slice(0, i)) === 'acquise') return t[i - 1]!.le;
  return null;
}

/**
 * True when a cold recall of an acquired notion is due at `maintenant`: the calendar of this notion for this
 * member (`calendrier.ts`), from the day he acquired it, has reached its date. A date never leaves this
 * function: the accompaniment only receives the boolean (REGLES §6, no difference of dates shown). Not the date of the
 * reviews: `revisions.ts` starts the same calendar at his first right answer, the check or the card he read.
 */
export function rappelDu(tentatives: readonly Tentative[], maintenant: Date): boolean {
  const debut = acquiseLe(tentatives);
  return debut ? rappelDepuis(tentatives, debut, maintenant) : false;
}

/**
 * Way (b) of CONTROLE-M1: the same calendar from any start, the date of the test that made an
 * objective « acquis » for one. The definition of an acquired notion does not change. `cal`: the reviews pass theirs ;
 * without it, the scale, which `rappelDu` keeps for the accompaniment.
 */
export function rappelDepuis(
  tentatives: readonly Tentative[],
  debut: Date,
  maintenant: Date,
  cal?: Calendrier,
): boolean {
  return revientLe(tentatives, debut, cal).getTime() <= maintenant.getTime();
}

// ---------------------------------------------------------------------------------------------
// Tiers

/** Closed list of tiers, named by what was worked on, never by a trader status (REGLES §8 ter). */
export const PALIERS = [
  {
    id: 'installe',
    modules: ['independance-education', 'parametres-tradingview'],
    comptesRendus: 0,
    ensuite: 'lecteur-de-marche',
    source: 'REGLES §12 et §8 ter (Paliers), D17',
  },
  {
    id: 'lecteur-de-marche',
    modules: [
      'independance-education',
      'parametres-tradingview',
      'prop-firms',
      'comprehension-de-marche',
    ],
    comptesRendus: 0,
    ensuite: 'redacteur-de-plans',
    source: 'REGLES §12 et §8 ter (Paliers), D17',
  },
  {
    id: 'redacteur-de-plans',
    modules: [
      'independance-education',
      'parametres-tradingview',
      'prop-firms',
      'comprehension-de-marche',
      'analyse-technique-et-gestion',
    ],
    comptesRendus: 2,
    // D16 : the practice never ends ; the last tier points to the routine, never to an end.
    ensuite: 'routine',
    source: 'REGLES §12 et §8 ter (Paliers), D17, D16',
  },
] as const satisfies readonly {
  id: string;
  modules: readonly ModuleId[];
  comptesRendus: number;
  ensuite: string;
  source: string;
}[];
export type PalierId = (typeof PALIERS)[number]['id'];

/**
 * Highest tier reached, or null: a conjunction of dated acts (validated modules, deposited replay
 * reports), never a rate. Deposited, not corrected: an unlock never waits for Eliott (D15).
 */
export function palierAtteint(
  etats: Readonly<Partial<Record<ModuleId, EtatModule | null>>>,
  comptesRendusDeposes: number,
): PalierId | null {
  let atteint: PalierId | null = null;
  for (const p of PALIERS) {
    const ok =
      p.modules.every((m) => etats[m] === 'valide') && comptesRendusDeposes >= p.comptesRendus;
    if (!ok) break;
    atteint = p.id;
  }
  return atteint;
}

// ---------------------------------------------------------------------------------------------
// Steps (phase 06, E12)

/**
 * Whether one step is open for a member (REGLES §12, D15): its `ouvrePar` proof is among the proofs
 * the member produced in its module. Nothing else opens a step: no correction, no answer of the
 * accompaniment, no percentage ; a failed test opens the next step too (its proof is `test-tente`).
 * Pure: the proofs come in as an argument, built by `preuvesDuModule`.
 */
export function etapeOuverte(etape: Etape, preuves: ReadonlySet<Preuve>): boolean {
  return preuves.has(etape.ouvrePar);
}

/**
 * The proofs of one module, walked along its chain (parcours.ts, `chaine`). The first step's own
 * proof (`premiere-visite` for the first module of the chain, `module-precedent-franchi` for the
 * others, as `parcours.ts` wrote them) holds when `moduleOuvert` holds and his return on the sentence
 * of the module before is passed (`seancePassee`) ; then each step counts its produced proof
 * (PREUVE_PRODUITE) only if it was itself open and submitted. An act recorded out of order, or in a
 * module that is not open, therefore opens nothing: one chain (REGLES §12). A module not published
 * (`p`) has no proof: `moduleOuvert` is false for it.
 */
export function preuvesDuModule(
  id: ModuleId,
  actes: Readonly<Partial<Record<ModuleId, ActesModule>>>,
  p: Publication = PUBLICATION,
): ReadonlySet<Preuve> {
  const preuves = new Set<Preuve>();
  const cible = moduleParcours(id);
  const premiere = cible.etapes[0];
  if (
    cible.etat !== 'ouvert' ||
    !premiere ||
    !moduleOuvert(id, actes, p) ||
    !seancePassee(id, actes)
  )
    return preuves;
  preuves.add(premiere.ouvrePar);
  const soumis = actes[id]?.soumis;
  for (const e of cible.etapes) {
    if (!etapeOuverte(e, preuves)) break;
    if (soumis?.has(e.type)) preuves.add(PREUVE_PRODUITE[e.type]);
  }
  return preuves;
}
