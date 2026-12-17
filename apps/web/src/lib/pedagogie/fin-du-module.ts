import 'server-only';

import { db } from '@/lib/db';

import { AUTO_EVALUATION } from './adaptation/input';
import type { LienCarte } from './carte-de-la-notion';
import { lireBanque, type ItemBanque } from './banques';
import { niveauAlerte } from './detection';
import { derniereSerieDuTest } from './dernier-test';
import { CERTITUDES, type Certitude } from './etats';
import { imagesDesQuestions, type ImageServie } from './images-questions';
import type { Lecon } from './lecon/schema';
import { objectifsPortes, questionDuMiroir } from './ouverture';
import { chaineOuverte, moduleParcours, type ModuleId, type TypeEtape } from './parcours';
import { CLE_TEST_DISPARITION } from './question-libre';

/**
 * The end of a module: the corrections of his notion test, read AFTER the attempt from the rows the
 * index kept, and the mirror rendered after the test, which reads again what he already stored: his answer
 * « avant » and his answer « après » to the question of the module, his self-assessment of each objective his served
 * cards carry, his sentence « si... alors » (a free answer). Nothing here judges, nothing is invented: a datum
 * he never stored reads as absent (null).
 */

/** REGLES §8 quinquies ③, notion test only: built from the stored item, never before the attempt. */
export type Correction = {
  readonly itemId: string;
  readonly reussie: boolean;
  /** The text of the right option (or options), never an index the page would resolve. */
  readonly reponse: string;
  readonly explication: string | null;
  readonly ancre: { readonly videoId: string; readonly debutMs: number } | null;
  /** A wrong answer only, the card that teaches its notion (« Pas compris » leads there) ; none, no link. */
  readonly carte?: LienCarte | null;
  /**
   * Right or wrong, the address of the video at the minute of its anchor (`lienVideo`) ; null or absent, the
   * minute stays text.
   */
  readonly video?: string | null;
};

/** The right option by its text: an index names its option, a string is the option itself. */
export function texteReponse(item: ItemBanque): string {
  const valeurs = Array.isArray(item.reponse) ? item.reponse : [item.reponse];
  return valeurs
    .map((v) => (typeof v === 'number' ? (item.options[v] ?? String(v)) : v))
    .join(' ; ');
}

export function corriger(item: ItemBanque, reussie: boolean): Correction {
  return {
    itemId: item.id,
    reussie,
    reponse: texteReponse(item),
    explication: item.explication,
    ancre: item.ancre,
  };
}

/**
 * One correction as the end screen shows it: its statement ; whether its question counts for his reviews ; and, read
 * from his row, the key of his answer (« Pourquoi je me suis trompé ») and its certitude.
 */
export type CorrectionVue = Correction & {
  readonly enonce: string;
  /**
   * A two-option question never comes back in his reviews (revisions.ts): a right guess there is promised nothing.
   * Absent (a correction built elsewhere), the same: never a promise that could lie.
   */
  readonly compte?: boolean;
  readonly attemptKey?: string;
  /** Absent on a row written before the certitude, or out of the closed list (read as none, as evenements.ts does). */
  readonly certitude?: Certitude;
  /** The notion of its item, for the page to find the card that teaches it. */
  readonly notionId?: string;
  /** The capture its statement is read on ; absent, or not drawable, no image. */
  readonly image?: ImageServie;
};

/**
 * The corrections of his LAST series of the notion test of this module (the most recent attempt on an item of its bank
 * names the series), in the order he answered, each built from the stored item and the verdict the row kept. Empty when
 * he never tried: the page then has nothing to correct.
 */
export async function correctionsDuDernierTest(
  userId: string,
  module: ModuleId,
): Promise<readonly CorrectionVue[]> {
  const items = new Map((await lireBanque('banque-tests', module)).map((i) => [i.id, i] as const));
  if (items.size === 0) return [];
  const serie = await derniereSerieDuTest(userId, module, [...items.keys()]);
  if (serie === null) return [];
  const lignes = await db.learningQuizAttempt.findMany({
    where: { userId, seriesId: serie },
    orderBy: { ordre: 'asc' },
    select: { itemId: true, reussie: true, attemptKey: true, certitude: true },
  });
  const images = await imagesDesQuestions(
    module,
    lignes.flatMap((l) => items.get(l.itemId) ?? []),
  );
  return lignes.flatMap((l) => {
    const item = items.get(l.itemId);
    if (!item) return [];
    const image = item.image ? images.get(item.image) : undefined;
    const certitude = CERTITUDES.find((c) => c === l.certitude);
    const vue: CorrectionVue = {
      ...corriger(item, l.reussie),
      enonce: item.enonce,
      notionId: item.notionId,
      compte: item.options.length !== 2,
      attemptKey: l.attemptKey,
      ...(certitude ? { certitude } : {}),
      ...(image ? { image } : {}),
    };
    return [vue];
  });
}

/** The sentence « si... alors » is stored as a free answer of the module, under this key and this moment. */
export const MOMENT_SI_ALORS = 'si-alors';
export const cleSiAlors = (module: ModuleId): string => `${module}.si-alors`;

/**
 * Product decision: at the mirror of module 1 only, after « si... alors », an optional line he
 * writes to himself. Once stored it is never read back here, not even its text (the mirror only knows it is kept) ; the
 * phase that closes « Rédacteur de plans » gives it back at the end of the formation.
 */
export const MOMENT_LETTRE = 'lettre';
export const cleLettre = (module: ModuleId): string => `${module}.lettre`;
export const lettreDemandee = (module: ModuleId): boolean => module === 'independance-education';

/**
 * Product decision: the next module opens by his return, in one
 * line, on how his sentence « si... alors » went in a real session, or « pas encore tradé ». Stored as a free answer under
 * the key of the module that OPENS (`cleSeance`, evenements.ts), with this moment, a meaning kept forever ; never a
 * moment of a card (`MOMENTS_QUESTION` stays closed).
 */
export const MOMENT_SEANCE = 'seance';

/** The module whose sentence comes back at the opening of this one: the module before it in the chain, or null. */
export function moduleDontRevientLaPhrase(module: ModuleId): ModuleId | null {
  const chaine = chaineOuverte();
  const i = chaine.findIndex((m) => m.id === module);
  return i > 0 ? chaine[i - 1]!.id : null;
}

/** His sentence « si... alors » to read again at the opening of this module, or null: no module before, none stored. */
export async function phraseARelire(userId: string, module: ModuleId): Promise<string | null> {
  const precedent = moduleDontRevientLaPhrase(module);
  if (!precedent) return null;
  const ligne = await db.formationFreeAnswer.findUnique({
    where: {
      userId_questionKey_moment: {
        userId,
        questionKey: cleSiAlors(precedent),
        moment: MOMENT_SI_ALORS,
      },
    },
    select: { answerText: true },
  });
  return ligne?.answerText ?? null;
}

/**
 * Product decision: card 8, the disappearance test, is the strongest moment of module 1 (« Le pic ») ; its
 * mirror recalls his answer there, his own words, beside his before and after. Read by the frozen key of that block.
 */
export const RAPPEL_DU_MIROIR: Partial<Readonly<Record<ModuleId, string>>> = {
  'independance-education': CLE_TEST_DISPARITION,
};

/** The last step of the module's chain: the mirror exists once it is submitted (after the test, for module 1). */
export function derniereEtape(module: ModuleId): TypeEtape | null {
  return moduleParcours(module).etapes.at(-1)?.type ?? null;
}

export type EtatAuto = (typeof AUTO_EVALUATION)[number];
export type PaireMiroir = { readonly question: string; readonly reponse: string | null };
export type EvaluationVue = {
  readonly id: string;
  readonly objectif: string;
  readonly etat: EtatAuto | null;
};
export type Miroir = {
  readonly avant: PaireMiroir | null;
  readonly apres: PaireMiroir | null;
  /** His last self-assessment of each objective the cards carry ; shown beside the check, never in the mirror itself. */
  readonly evaluations: readonly EvaluationVue[];
  readonly siAlors: string | null;
  /** His answer to the card this module's mirror recalls (« Le pic »), or null: no such card, or no answer stored. */
  readonly rappel: string | null;
  /** His letter: to write, kept (never its text), or null when this module's mirror does not ask it. */
  readonly lettre: 'a-ecrire' | 'gardee' | null;
  /**
   * Product decision: the mirror invites him to play the session of his sentence alone, if he wants. Module 1 only (the
   * session it names opens module 2), once his sentence is kept (without one, module 2 opens asking nothing), and never
   * when that sentence reads as a crisis: no invitation to trade alone under the crisis help.
   */
  readonly seul: boolean;
};

/** The module whose mirror carries the invitation « Seul »: typed, so a renamed module fails the build, never silently. */
const MODULE_DU_SEUL: ModuleId = 'independance-education';

/**
 * A stored sentence that reads as a crisis, by the reading the actions use ; on the cleaned text only (the raw input is not
 * kept): the screen also hides « Seul » when an answer of the visit came back with a crisis level.
 */
const enCrise = (texte: string): boolean => niveauAlerte(texte) !== null;

/** What a module's served cards must carry for its mirror (REGLES §15 point 23): each one missing is a red witness. */
export type ManqueMiroir = 'avant' | 'apres' | 'auto-evaluation';

/**
 * PURE: what the served cards of this module lack for its mirror. A module without a question « après », or whose
 * cards carry no objective (no self-assessment), returns it here ; the mirror shows the datum absent, never invented.
 */
export function manquesDuMiroir(
  module: ModuleId,
  lecons: readonly Lecon[],
): readonly ManqueMiroir[] {
  const manques: ManqueMiroir[] = [];
  if (!questionDuMiroir(module, lecons, 'avant')) manques.push('avant');
  if (!questionDuMiroir(module, lecons, 'apres')) manques.push('apres');
  if (objectifsPortes(module, lecons).length === 0) manques.push('auto-evaluation');
  return manques;
}

const etatDe = (payload: unknown): EtatAuto | null => {
  const r = (payload as { reponse?: unknown } | null)?.reponse;
  return (AUTO_EVALUATION as readonly unknown[]).includes(r) ? (r as EtatAuto) : null;
};

/**
 * The mirror of this module for this member, read from what he stored: the questions « avant » and « après » re-read in
 * the served cards (the same reading as the screens that asked them), his two answers, his last hot self-assessment of
 * each objective the cards carry, his sentence « si... alors ».
 */
export async function miroirDuModule(
  userId: string,
  module: ModuleId,
  lecons: readonly Lecon[],
): Promise<Miroir> {
  const avant = questionDuMiroir(module, lecons, 'avant');
  const apres = questionDuMiroir(module, lecons, 'apres');
  const portes = objectifsPortes(module, lecons);
  const rappel = RAPPEL_DU_MIROIR[module] ?? null;
  const cles = [
    ...new Set(
      [avant?.questionKey, apres?.questionKey, cleSiAlors(module), rappel].filter(Boolean),
    ),
  ] as string[];
  const [reponses, evaluations, lettre] = await Promise.all([
    db.formationFreeAnswer.findMany({
      where: { userId, questionKey: { in: cles } },
      select: { questionKey: true, moment: true, answerText: true },
    }),
    portes.length > 0
      ? db.learningEvent.findMany({
          where: { userId, kind: 'auto_evaluation', objectifId: { in: portes.map((o) => o.id) } },
          // The server's clock alone gives the order (CONTRAT-DONNEES.md, the journal): a device may be hours wrong.
          orderBy: { recordedAt: 'asc' },
          select: { objectifId: true, payload: true },
        })
      : Promise.resolve([]),
    // His letter: whether it is kept, never its text (it comes back only at the end of the formation).
    lettreDemandee(module)
      ? db.formationFreeAnswer.findFirst({
          where: { userId, questionKey: cleLettre(module), moment: MOMENT_LETTRE },
          select: { id: true },
        })
      : Promise.resolve(undefined),
  ]);
  const reponse = (questionKey: string, moment: string) =>
    reponses.find((r) => r.questionKey === questionKey && r.moment === moment)?.answerText ?? null;
  const etats = new Map<string, EtatAuto>();
  for (const e of evaluations) {
    const etat = etatDe(e.payload);
    if (e.objectifId && etat) etats.set(e.objectifId, etat);
  }
  const siAlors = reponse(cleSiAlors(module), MOMENT_SI_ALORS);
  return {
    avant: avant ? { question: avant.enonce, reponse: reponse(avant.questionKey, 'avant') } : null,
    apres: apres ? { question: apres.enonce, reponse: reponse(apres.questionKey, 'apres') } : null,
    evaluations: portes.map((o) => ({
      id: o.id,
      objectif: o.contenu,
      etat: etats.get(o.id) ?? null,
    })),
    siAlors,
    rappel: rappel ? reponse(rappel, 'carte') : null,
    lettre: lettre === undefined ? null : lettre ? 'gardee' : 'a-ecrire',
    seul: module === MODULE_DU_SEUL && siAlors !== null && !enCrise(siAlors),
  };
}
