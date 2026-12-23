import 'server-only';

import { db } from '@/lib/db';
import { relectureAnnoncee } from '@/lib/legal/preavis-formation';

import { AUTO_EVALUATION } from './adaptation/input';
import type { LienCarte } from './carte-de-la-notion';
import { lireBanque, type ItemBanque } from './banques';
import { aCompteRendu } from './compte-rendu';
import { lireCompteRendu } from './compte-rendu-serveur';
import { COPY } from './copy';
import { niveauAlerte, type NiveauAlerte } from './detection';
import { derniereSerieDuTest } from './dernier-test';
import { casDeLEpreuve } from './epreuve/reserve';
import { CERTITUDES, type Certitude } from './etats';
import type { GraphiqueServi } from './graphique';
import { imagesDesQuestions, type ImageServie } from './images-questions';
import type { Lecon } from './lecon/schema';
import { objectifsPortes, questionDuMiroir } from './ouverture';
import {
  chaineOuverte,
  moduleParcours,
  numeroAffiche,
  type ModuleId,
  type TypeEtape,
} from './parcours';
import { CLE_TEST_DISPARITION, MOMENT_LIEN } from './question-libre';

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
  /** The chart its statement is read on ; absent, no chart. */
  readonly graphique?: GraphiqueServi;
  /** Its options, in the order of the bank: he has answered, so they hide nothing any more. */
  readonly options?: readonly string[];
  /**
   * The rank of his own answer among them, read by its text in his row ; absent when the row is older than the column, when
   * he chose several, or when the option was reworded since: then his answer is not shown, never another one in its place.
   */
  readonly choix?: number;
};

/** The rank his row names in these options, or -1. */
function rangChoisi(brut: unknown, options: readonly string[]): number {
  return Array.isArray(brut) && brut.length === 1 && typeof brut[0] === 'string'
    ? options.indexOf(brut[0])
    : -1;
}

/**
 * The corrections of his LAST series of the notion test of this module (the most recent attempt on an item of its bank
 * names the series), in the order he answered, each built from the stored item and the verdict the row kept. Empty when
 * he never tried: the page then has nothing to correct.
 */
export async function correctionsDuDernierTest(
  userId: string,
  module: ModuleId,
): Promise<readonly CorrectionVue[]> {
  // The cases a later passage of the exam draws from are corrected as the questions of the test are.
  const [test, reserve] = await Promise.all([
    lireBanque('banque-tests', module),
    casDeLEpreuve(module),
  ]);
  const items = new Map([...reserve, ...test].map((i): [string, ItemBanque] => [i.id, i]));
  if (test.length === 0) return [];
  const serie = await derniereSerieDuTest(userId, module, [...items.keys()]);
  if (serie === null) return [];
  const lignes = await db.learningQuizAttempt.findMany({
    where: { userId, seriesId: serie },
    orderBy: { ordre: 'asc' },
    select: { itemId: true, reussie: true, attemptKey: true, certitude: true, choix: true },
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
    const choix = rangChoisi(l.choix, item.options);
    const vue: CorrectionVue = {
      ...corriger(item, l.reussie),
      enonce: item.enonce,
      notionId: item.notionId,
      compte: item.options.length !== 2,
      attemptKey: l.attemptKey,
      ...(certitude ? { certitude } : {}),
      ...(image ? { image } : {}),
      ...(item.graphique ? { graphique: item.graphique } : {}),
      options: item.options,
      ...(choix >= 0 ? { choix } : {}),
    };
    return [vue];
  });
}

/** The sentence « si... alors » is stored as a free answer of the module, under this key and this moment. */
export const MOMENT_SI_ALORS = 'si-alors';
export const cleSiAlors = (module: ModuleId): string => `${module}.si-alors`;

/**
 * Product decision: at the mirror of module 1 only, after « si... alors », an optional line he
 * writes to himself. Once stored, that mirror never shows its text (it says it is kept) ; the mirror that closes
 * the formation gives it back, dated, before anything else (`Miroir.lettreRendue`).
 */
export const MOMENT_LETTRE = 'lettre';
export const cleLettre = (module: ModuleId): string => `${module}.lettre`;
const MODULE_DE_LA_LETTRE: ModuleId = 'independance-education';
export const lettreDemandee = (module: ModuleId): boolean => module === MODULE_DE_LA_LETTRE;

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

/** The module that closes the formation: the last of the open chain, so a module opened later moves the end by itself. */
const closLaFormation = (module: ModuleId): boolean => chaineOuverte().at(-1)?.id === module;

/**
 * Product decision: the test of card 8 comes back at three levels, the end of module 2, of module 4 and of the
 * formation, all his answers side by side: his words and his chart of then, his words of each level closed since, his
 * words of the day. Nothing new is asked nor kept: his words of a level are what he wrote in that module, alone in front
 * of a chart, under the question he then answered. Module 2: the expectation of his first replay (the frozen key of that
 * block) ; modules 4 and 5: the daily reading of his sealed replay report.
 */
const estUnPalier = (module: ModuleId): boolean =>
  module === 'parametres-tradingview' ||
  module === 'comprehension-de-marche' ||
  closLaFormation(module);
const cleDuPremierReplay = (module: ModuleId): string | null =>
  module === 'parametres-tradingview' ? `${module}.mon-premier-replay` : null;
/** The levels of this mirror, oldest first, its own module last ; none when the module is no level. */
const paliersDuMiroir = (module: ModuleId): readonly ModuleId[] => {
  if (!estUnPalier(module)) return [];
  const chaine = chaineOuverte().map((m) => m.id);
  return [...chaine.slice(0, chaine.indexOf(module)).filter(estUnPalier), module];
};

/** The day he wrote it, in full, on the formation's clock (Paris): months may have passed. */
const JOUR = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Europe/Paris',
});
/** « Module 1 · 22 décembre 2026 », in the words the app already uses. */
const quand = (module: ModuleId, le: Date): string =>
  COPY['rail.module'].replace('{n}', () => String(numeroAffiche(module))) +
  COPY['meta.separateur'] +
  JOUR.format(le);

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
/** Words of his given back: the module and the day he wrote them, the question as he saw it, his answer. */
export type MotsDates = {
  readonly quand: string;
  readonly question: string;
  /** The question is the instruction of a card (« ouvre ton graphique »): nothing to do here, so the screen folds it. */
  readonly consigne: boolean;
  readonly reponse: string;
};
export type Palier = {
  readonly alors: MotsDates;
  /** The address of his chart, as its one writer checked it (`deposerProductionAction`), or null: he gave none. */
  readonly lien: string | null;
  /** What he wrote at each level closed since, oldest first ; a level where nothing is kept is left out. */
  readonly entre: readonly MotsDates[];
  /** What he wrote in this module alone in front of a chart, under its own question ; null, nothing kept. */
  readonly duJour: MotsDates | null;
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
  /** The mirror that closes the formation only: his letter, given back whole and dated ; null, he wrote none. */
  readonly lettreRendue: { readonly texte: string; readonly quand: string } | null;
  /** A level only (`estUnPalier`): the test of card 8 come back ; null, he wrote nothing there, so nothing shows. */
  readonly palier: Palier | null;
  /**
   * Product decision: the mirror invites him to play the session of his sentence alone, if he wants. Module 1 only (the
   * session it names opens module 2), once his sentence is kept (without one, module 2 opens asking nothing), and never
   * when a text of his this mirror shows reads as a crisis (`niveau`), nor when his letter does, which it only says kept:
   * no invitation to trade alone under the crisis help, nor on the visit after it.
   * Read on the cleaned text only (the raw input is not kept): the screen also hides it when an answer of the visit came
   * back with a crisis level.
   */
  readonly seul: boolean;
  /** The crisis level of the texts of his the mirror shows again, every one of them: the help stands over them. */
  readonly niveau: NiveauAlerte | null;
};

/** The module whose mirror carries the invitation « Seul »: typed, so a renamed module fails the build, never silently. */
const MODULE_DU_SEUL: ModuleId = 'independance-education';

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
  const paliers = paliersDuMiroir(module);
  const cles = [
    ...new Set(
      [
        avant?.questionKey,
        apres?.questionKey,
        cleSiAlors(module),
        rappel,
        ...(paliers.length > 0 ? [CLE_TEST_DISPARITION, ...paliers.map(cleDuPremierReplay)] : []),
        closLaFormation(module) ? cleLettre(MODULE_DE_LA_LETTRE) : null,
      ].filter(Boolean),
    ),
  ] as string[];
  const [reponses, evaluations, lettre, rapports] = await Promise.all([
    db.formationFreeAnswer.findMany({
      where: { userId, questionKey: { in: cles } },
      select: {
        questionKey: true,
        moment: true,
        questionText: true,
        answerText: true,
        createdAt: true,
      },
    }),
    portes.length > 0
      ? db.learningEvent.findMany({
          where: { userId, kind: 'auto_evaluation', objectifId: { in: portes.map((o) => o.id) } },
          // The server's clock alone gives the order (CONTRAT-DONNEES.md, the journal): a device may be hours wrong.
          orderBy: { recordedAt: 'asc' },
          select: { objectifId: true, payload: true },
        })
      : Promise.resolve([]),
    // His letter: whether it is kept. Its text is never shown here (it comes back at the end of the formation), and is
    // read for « Seul » alone, once the privacy page says the filter reads his texts again.
    lettreDemandee(module)
      ? db.formationFreeAnswer.findFirst({
          where: { userId, questionKey: cleLettre(module), moment: MOMENT_LETTRE },
          select: { id: true, answerText: relectureAnnoncee() },
        })
      : Promise.resolve(undefined),
    Promise.all(
      paliers
        .filter((m) => aCompteRendu(m))
        .map(async (m) => ({ module: m, ...(await lireCompteRendu(userId, m)) })),
    ),
  ]);
  const ligne = (questionKey: string, moment: string) =>
    reponses.find((r) => r.questionKey === questionKey && r.moment === moment);
  const reponse = (questionKey: string, moment: string) =>
    ligne(questionKey, moment)?.answerText ?? null;
  const etats = new Map<string, EtatAuto>();
  for (const e of evaluations) {
    const etat = etatDe(e.payload);
    if (e.objectifId && etat) etats.set(e.objectifId, etat);
  }
  const siAlors = reponse(cleSiAlors(module), MOMENT_SI_ALORS);
  const dAvant = avant ? reponse(avant.questionKey, 'avant') : null;
  const dApres = apres ? reponse(apres.questionKey, 'apres') : null;
  const duRappel = rappel ? reponse(rappel, 'carte') : null;
  const mots = (de: ModuleId, questionKey: string): MotsDates | null => {
    const l = ligne(questionKey, 'carte');
    return l
      ? {
          quand: quand(de, l.createdAt),
          question: l.questionText,
          consigne: true,
          reponse: l.answerText,
        }
      : null;
  };
  const motsDuPalier = (de: ModuleId): MotsDates | null => {
    const replay = cleDuPremierReplay(de);
    if (replay) return mots(de, replay);
    const rapport = rapports.find((r) => r.module === de);
    const lecture = rapport?.avant?.['lecture-daily'];
    return rapport?.scelleLe && lecture
      ? {
          quand: quand(de, rapport.scelleLe),
          question: COPY['compte-rendu.avant.lecture-daily'],
          consigne: false,
          reponse: lecture,
        }
      : null;
  };
  const alors = paliers.length > 0 ? mots('independance-education', CLE_TEST_DISPARITION) : null;
  const palier: Palier | null = alors
    ? {
        alors,
        lien: reponse(CLE_TEST_DISPARITION, MOMENT_LIEN),
        entre: paliers.slice(0, -1).flatMap((m) => motsDuPalier(m) ?? []),
        duJour: motsDuPalier(module),
      }
    : null;
  const rendue = closLaFormation(module)
    ? ligne(cleLettre(MODULE_DE_LA_LETTRE), MOMENT_LETTRE)
    : undefined;
  // Every text of his this mirror shows again: one that reads as a crisis brings the help over all of them. Until the
  // privacy page names them, his sentence « si... alors » alone, the one it names.
  const remontres = relectureAnnoncee()
    ? [
        dAvant,
        dApres,
        siAlors,
        duRappel,
        palier?.alors.reponse,
        ...(palier?.entre.map((m) => m.reponse) ?? []),
        palier?.duJour?.reponse,
        rendue?.answerText,
      ]
    : [siAlors];
  const niveau = niveauAlerte(...remontres.filter((t) => typeof t === 'string'));
  const lettreCalme = !lettre?.answerText || niveauAlerte(lettre.answerText) === null;
  return {
    avant: avant ? { question: avant.enonce, reponse: dAvant } : null,
    apres: apres ? { question: apres.enonce, reponse: dApres } : null,
    evaluations: portes.map((o) => ({
      id: o.id,
      objectif: o.contenu,
      etat: etats.get(o.id) ?? null,
    })),
    siAlors,
    rappel: duRappel,
    lettre: lettre === undefined ? null : lettre ? 'gardee' : 'a-ecrire',
    lettreRendue: rendue
      ? { texte: rendue.answerText, quand: quand(MODULE_DE_LA_LETTRE, rendue.createdAt) }
      : null,
    palier,
    seul: module === MODULE_DU_SEUL && siAlors !== null && niveau === null && lettreCalme,
    niveau,
  };
}
