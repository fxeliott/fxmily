/**
 * The check at the end of a module (« QCM juste +
 * texte envoyé »): objective by objective, « acquis » or « pas encore », computed at read time from what is already
 * stored (his attempts, his free answers), never stored itself. The first passage is never blocked: nothing here opens
 * or closes a step. Nothing read from storage, no clock read ; server-only, as the adaptive calendar it reaches reports
 * its failures (`calendrier-fsrs.ts`). The same rule for every module: a new module brings its data only (the
 * `objectif:` of its cards, the notions of objectifs.ts, its test bank).
 */
import type { ItemBanque } from './banques';
import { legendeGraphique } from './graphique';
import { assembler, CHOIX_NEUTRE, type Lecon } from './lecon/schema';
import { OBJECTIFS, VERBES, VERBES_A_CAPTURE } from './objectifs';
import type { ModuleId } from './parcours';
import { cleCarte, cleEpreuve } from './evenements';
import { cleQuestionLibre } from './question-libre';
import { PREFIXE_REVISION, type LigneRevision } from './revisions';
import { lireScene, motsDuMoment } from './scene';
import { tientSansImage } from './tient-sans-image';

export type EtatControle = 'acquis' | 'pas-encore';

/** A free answer he sent, by its key and its moment (the unique row of `formationFreeAnswer`). */
export const cleEcrite = (questionKey: string, moment: string): string =>
  `${questionKey}|${moment}`;

/** An objective of the check: carried by a served card of the module, with what proves it. */
export type ObjectifDuControle = {
  readonly id: string;
  /** Its text for the member (objectifs.ts `texte`). */
  readonly texte: string;
  readonly notions: readonly string[];
  /**
   * Its verb commands a written production: a free question (rédiger, décrire), or, by rule R2, a replay report
   * (justifier, construire, corriger, placer, tracer). « acquis » also asks his written answers sent, as for the free
   * questions.
   */
  readonly ecrit: boolean;
  /**
   * Rule R2: its verb asks a capture only Eliott reads (objectifs.ts `VERBES_A_CAPTURE`). The replay report
   * is not built and the check reads none: « pas encore » whatever the test and his written answers say.
   */
  readonly attendLeCompteRendu: boolean;
  /** `cleEcrite` of each free question of the cards that carry it, the moment « avant » left out. */
  readonly questionsEcrites: readonly string[];
  /**
   * A card crossed by the hand (`Scene.parLaMain`): its question, and the key of the card. The card done, with its sheet kept
   * and read again by the server, proves as much as the text he may add, or had left before.
   */
  readonly parLaMain?: Readonly<Record<string, string>>;
};
/** The key of the card whose gestures stand for its question ; null for a card crossed by its text. */
const parLaMain = (module: ModuleId, lecon: Lecon): string | null =>
  lireScene(assembler(lecon, CHOIX_NEUTRE)).scene?.parLaMain ? cleCarte(module, lecon.carte) : null;

/**
 * A question of the notion test, as the check reads it (an `ItemBanque` is one). `reserve`: a case only a later passage of the
 * exam asks, so its absence from a first series takes nothing from him.
 */
export type QuestionDuTest = Pick<
  ItemBanque,
  'id' | 'notionId' | 'options' | 'image' | 'imageFacultative'
> & { readonly reserve?: true };

/** The series of a later passage of the exam (epreuve/questions.ts): the server drew its questions, and sealed them whole. */
export const PREFIXE_EPREUVE = 'epreuve.';
/** His lines without the series of an exam under way (epreuve/suivi.ts): its verdicts come after the last act, never before. */
export function sansLesRetenues<T extends { readonly seriesId: string }>(
  lignes: readonly T[],
  epreuves: ReadonlyMap<ModuleId, { readonly retenue: string | null }>,
): readonly T[] {
  const retenues = new Set([...epreuves.values()].map((e) => e.retenue));
  return lignes.filter((l) => !retenues.has(l.seriesId));
}
/** The morning of his exam, which followed his plan: it says what he saw and what he decided, as a text of his would. */
export const cleMatinDeLEpreuve = (module: ModuleId): string => `${cleEpreuve(module)}.matin`;

/** A two-option question is found by chance one time out of two: it never counts (etats.ts, revisions.ts). */
const compte = (q: QuestionDuTest) => q.options.length !== 2;

/**
 * PURE: the objectives the served cards of this module carry, in their order, each once (the same reading as
 * `objectifsPortes`), with the free questions of their cards. A card whose objective the code does not hold is left out
 * here and named by `defautsDuContenu`.
 */
export function objectifsDuControle(
  module: ModuleId,
  lecons: readonly Lecon[],
): readonly ObjectifDuControle[] {
  const portes = new Map<
    string,
    {
      texte: string;
      notions: readonly string[];
      ecrit: boolean;
      attendLeCompteRendu: boolean;
      ecrites: string[];
      main: Record<string, string>;
    }
  >();
  for (const lecon of lecons) {
    if (lecon.module !== module) continue;
    const o = OBJECTIFS.find((x) => x.id === lecon.objectif && x.module === module);
    if (!o) continue;
    const p = portes.get(o.id) ?? {
      texte: o.texte ?? o.contenu,
      notions: o.notions,
      ecrit: VERBES[o.verbe] !== 'test-de-notion',
      attendLeCompteRendu: VERBES_A_CAPTURE.includes(o.verbe),
      ecrites: [],
      main: {},
    };
    portes.set(o.id, p);
    const main = parLaMain(module, lecon);
    for (const n of assembler(lecon, CHOIX_NEUTRE)) {
      if (n.nature !== 'bloc' || n.bloc.type !== 'question-libre') continue;
      const q = cleQuestionLibre(module, n.bloc.attributs);
      if (!q || q.moment === 'avant') continue;
      const cle = cleEcrite(q.questionKey, q.moment);
      if (!p.ecrites.includes(cle)) p.ecrites.push(cle);
      if (main && q.moment === 'carte') p.main[cle] = main;
      if (q.moment === 'apres') p.main[cle] = cleMatinDeLEpreuve(module);
    }
  }
  return [...portes].map(([id, p]) => ({
    id,
    texte: p.texte,
    notions: p.notions,
    ecrit: p.ecrit,
    attendLeCompteRendu: p.attendLeCompteRendu,
    questionsEcrites: p.ecrites,
    ...(Object.keys(p.main).length > 0 ? { parLaMain: p.main } : {}),
  }));
}

const parDate = (a: LigneRevision, b: LigneRevision) =>
  a.le.getTime() - b.le.getTime() || a.ordre - b.ordre;

/**
 * PURE: his LAST series of the notion test, in his order: the series of his most recent attempt on an item of its bank,
 * a review left out (a review serves the items of the test too, under its own series). Empty when he never tried.
 */
export function derniereSerieDuTest(
  questionsDuTest: readonly QuestionDuTest[],
  lignes: readonly LigneRevision[],
): readonly LigneRevision[] {
  const ids = new Set(questionsDuTest.map((q) => q.id));
  const du = lignes
    .filter((l) => ids.has(l.itemId) && !l.seriesId.startsWith(PREFIXE_REVISION))
    .sort(parDate);
  const derniere = du.at(-1);
  return derniere ? du.filter((l) => l.seriesId === derniere.seriesId) : [];
}

/** PURE: the first and the last answer of that last series (the gain of the moment reads its window) ; null without one. */
export function bornesDeLaDerniereSerie(
  questionsDuTest: readonly QuestionDuTest[],
  lignes: readonly LigneRevision[],
): { readonly debut: Date; readonly fin: Date } | null {
  const serie = derniereSerieDuTest(questionsDuTest, lignes);
  const premiere = serie[0];
  const derniere = serie.at(-1);
  return premiere && derniere ? { debut: premiere.le, fin: derniere.le } : null;
}

export type VerdictObjectif = {
  readonly id: string;
  readonly texte: string;
  readonly etat: EtatControle;
  /** « acquis »: the date of the test series that proved it, from which its notions come back (calendrier.ts) ; else null. */
  readonly depuis: Date | null;
};

export type EntreesControle = {
  readonly objectifs: readonly ObjectifDuControle[];
  /** The servable items of the module's notion test bank. */
  readonly questionsDuTest: readonly QuestionDuTest[];
  /** His attempts on the notions of the module: the test, the video questions, the reviews. */
  readonly lignes: readonly LigneRevision[];
  /** `cleEcrite` of each free answer he sent (the app never judges its text), and the key of each card he has done. */
  readonly ecrits: ReadonlySet<string>;
  /** The objectives his exam also asks by a gesture, with what it showed: proven, or not. An objective it leaves out asks none. */
  readonly gestes?: ReadonlyMap<string, boolean>;
};

/**
 * PURE, one verdict per objective: « acquis » when each counted question of the test on its notions has, in his LAST
 * series, a right answer without « Je devine » (a question missing from that series, a test not finished, is not proven ;
 * only one read on an image may be missing from it: not asked that day for want of its image, it takes nothing from him),
 * the questions of a later passage of the exam are the ones the server drew, no other), and, for an objective proved by writing,
 * each of its free questions has his answer sent ; and, for one his exam also asks by a gesture, that gesture ; and no review on its notions
 * missed since that series. Otherwise « pas encore ». An objective without a counted question is never « acquis », nor
 * one that waits for the replay report (`attendLeCompteRendu`).
 */
export function verdictsDuControle(e: EntreesControle): readonly VerdictObjectif[] {
  const serie = derniereSerieDuTest(e.questionsDuTest, e.lignes);
  const fin = serie.at(-1)?.le ?? null;
  const tiree = serie.at(-1)?.seriesId.startsWith(PREFIXE_EPREUVE) === true;
  return e.objectifs.map((o) => {
    const notions = new Set(o.notions);
    const qs = e.questionsDuTest.filter(
      (q) =>
        notions.has(q.notionId) &&
        compte(q) &&
        (serie.some((l) => l.itemId === q.id) || (!tiree && !q.reserve && tientSansImage(q))),
    );
    const juste = (q: QuestionDuTest) => {
      const d = serie.filter((l) => l.itemId === q.id).at(-1);
      return d !== undefined && d.reussie && d.certitude !== 'devine';
    };
    const auTest = fin !== null && qs.length > 0 && qs.every(juste);
    const ecrit =
      !o.ecrit ||
      (o.questionsEcrites.length > 0 &&
        o.questionsEcrites.every((c) => e.ecrits.has(c) || e.ecrits.has(o.parLaMain?.[c] ?? c)));
    const rappelRate =
      fin !== null &&
      e.lignes.some(
        (l) =>
          l.seriesId.startsWith(PREFIXE_REVISION) &&
          notions.has(l.notionId) &&
          !l.binaire &&
          !l.reussie &&
          l.le.getTime() > fin.getTime(),
      );
    const geste = e.gestes?.get(o.id) ?? true;
    const acquis = !o.attendLeCompteRendu && auTest && ecrit && geste && !rappelRate;
    return {
      id: o.id,
      texte: o.texte,
      etat: acquis ? 'acquis' : 'pas-encore',
      depuis: acquis ? fin : null,
    };
  });
}

/** What the reviews read of an objective « acquis »: its notions come back from this date. */
export type RappelDuControle = { readonly notions: readonly string[]; readonly depuis: Date };

/** PURE: the recalls of the check, one per objective « acquis ». */
export function rappelsDuControle(
  objectifs: readonly ObjectifDuControle[],
  verdicts: readonly VerdictObjectif[],
): readonly RappelDuControle[] {
  return verdicts.flatMap((v) => {
    const o = objectifs.find((x) => x.id === v.id);
    return v.etat === 'acquis' && v.depuis && o ? [{ notions: o.notions, depuis: v.depuis }] : [];
  });
}

/** PURE: what the estimated length reads in the served cards: their words and the free questions he must answer. */
export function mesureDuCours(
  module: ModuleId,
  lecons: readonly Lecon[],
): { readonly mots: number; readonly questionsLibres: number } {
  let mots = 0;
  let questionsLibres = 0;
  for (const lecon of lecons) {
    if (lecon.module !== module) continue;
    const main = parLaMain(module, lecon) !== null;
    for (const n of assembler(lecon, CHOIX_NEUTRE)) {
      const brut = n.nature === 'texte' ? n.texte : n.bloc.texte;
      // The candles and the marks of a chart are drawn, never read: only its legend is words.
      // So are the data of a stage ; a moment is read without the names of its lines.
      const type = n.nature === 'bloc' ? n.bloc.type : 'texte';
      const texte =
        type === 'graphique'
          ? legendeGraphique(brut)
          : type === 'scene'
            ? ''
            : type === 'moment'
              ? motsDuMoment(brut)
              : brut;
      mots += texte.split(/\s+/u).filter(Boolean).length;
      // A sentence he may add is not time he must give.
      if (
        n.nature === 'bloc' &&
        n.bloc.type === 'question-libre' &&
        !(main && !n.bloc.attributs['moment'])
      )
        questionsLibres++;
    }
  }
  return { mots, questionsLibres };
}

export type DefautContenu =
  | { readonly defaut: 'objectif-inconnu'; readonly carte: string; readonly objectif: string }
  | { readonly defaut: 'objectif-sans-question-du-test'; readonly objectif: string }
  | { readonly defaut: 'objectif-ecrit-sans-question-libre'; readonly objectif: string }
  | { readonly defaut: 'objectif-sans-texte'; readonly objectif: string }
  | {
      readonly defaut: 'question-du-test-hors-objectif';
      readonly question: string;
      readonly notion: string;
    };

/**
 * PURE, the content check of the end of a module (red when not empty): a card aims at an objective the code does not
 * hold for its module ; a carried objective has no counted question of the test on its notions (it could never be
 * « acquis ») ; an objective proved by writing has no free question in its cards ; a carried objective has no text for
 * the member (the design text would be shown) ; rule R1: a counted question of the test has a notion of no
 * objective of the module (it would count for nothing).
 */
export function defautsDuContenu(
  module: ModuleId,
  lecons: readonly Lecon[],
  questionsDuTest: readonly QuestionDuTest[],
): readonly DefautContenu[] {
  const defauts: DefautContenu[] = [];
  for (const lecon of lecons) {
    if (lecon.module !== module || !lecon.objectif) continue;
    if (!OBJECTIFS.some((x) => x.id === lecon.objectif && x.module === module))
      defauts.push({ defaut: 'objectif-inconnu', carte: lecon.carte, objectif: lecon.objectif });
  }
  for (const o of objectifsDuControle(module, lecons)) {
    const notions = new Set(o.notions);
    if (!questionsDuTest.some((q) => notions.has(q.notionId) && compte(q)))
      defauts.push({ defaut: 'objectif-sans-question-du-test', objectif: o.id });
    if (o.ecrit && o.questionsEcrites.length === 0)
      defauts.push({ defaut: 'objectif-ecrit-sans-question-libre', objectif: o.id });
    if (!OBJECTIFS.find((x) => x.id === o.id)?.texte)
      defauts.push({ defaut: 'objectif-sans-texte', objectif: o.id });
  }
  const notionsDuModule = new Set(
    OBJECTIFS.filter((x) => x.module === module).flatMap((x) => x.notions),
  );
  for (const q of questionsDuTest)
    if (compte(q) && !notionsDuModule.has(q.notionId))
      defauts.push({
        defaut: 'question-du-test-hors-objectif',
        question: q.id,
        notion: q.notionId,
      });
  return defauts;
}
