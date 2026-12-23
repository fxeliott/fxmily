import 'server-only';

import { db } from '@/lib/db';

import { idsDeLAvantTest, lireBanque, servable } from './banques';
import {
  bornesDeLaDerniereSerie,
  cleEcrite,
  cleMatinDeLEpreuve,
  mesureDuCours,
  objectifsDuControle,
  rappelsDuControle,
  sansLesRetenues,
  verdictsDuControle,
  type QuestionDuTest,
  type RappelDuControle,
  type VerdictObjectif,
} from './controle';
import { casDeLEpreuve } from './epreuve/reserve';
import { lireEpreuves, type EpreuveDuModule } from './epreuve/suivi';
import { tentativeDepuisLigne } from './evenements';
import type { Lecon } from './lecon/schema';
import { cartesServies, type CarteServie } from './lecons';
import { moduleParcours, type ModuleId } from './parcours';
import type { LigneRevision } from './revisions';
import { QUESTIONS_PAR_VIDEO } from './seuils';
import { ligneDureeEstimee } from './vue-parcours';

/**
 * The reads of the check at the end of a module (controle.ts): the rows already kept, no new column.
 * His attempts on the notions of the module, the free answers he sent (their key and moment only, never their text), the
 * servable items of its notion test bank.
 */
async function lignesDuModule(userId: string, module: ModuleId): Promise<LigneRevision[]> {
  const lignes = await db.learningQuizAttempt.findMany({
    where: { userId, notionId: { startsWith: `${module}.` } },
    select: {
      itemId: true,
      notionId: true,
      seriesId: true,
      reussie: true,
      binaire: true,
      contexteNeuf: true,
      ordre: true,
      answeredAt: true,
      certitude: true,
    },
  });
  return lignes.map((l) => ({
    ...tentativeDepuisLigne(l),
    notionId: l.notionId,
    seriesId: l.seriesId,
    choix: null,
  }));
}

/**
 * What he has written, by key and moment, and the cards he has done, for those crossed by the hand (controle.ts), each with the
 * server's hour ; never a text. The one reader of both: the check at the end of a module and the masteries
 * (maitrises-ecriture.ts) say « acquis » on the same proofs.
 */
export async function preuvesEcrites(
  userId: string,
  epreuves?: ReadonlyMap<ModuleId, EpreuveDuModule>,
): Promise<ReadonlyMap<string, Date>> {
  const [lignes, cartes, joues] = await Promise.all([
    db.formationFreeAnswer.findMany({
      where: { userId },
      select: { questionKey: true, moment: true, createdAt: true },
    }),
    db.learningEvent.findMany({
      where: { userId, kind: 'unite_completee', unitKey: { contains: '.carte.' } },
      select: { unitKey: true, recordedAt: true },
    }),
    epreuves ?? lireEpreuves(userId),
  ]);
  return new Map([
    ...[...joues].flatMap(([m, e]) => (e.matin ? [[cleMatinDeLEpreuve(m), e.matin] as const] : [])),
    ...lignes.map((l) => [cleEcrite(l.questionKey, l.moment), l.createdAt] as const),
    ...cartes.flatMap((l) => (l.unitKey ? [[l.unitKey, l.recordedAt] as const] : [])),
  ]);
}
/** His writings and, by module, what the gestures of his exam showed: read together, so one verdict never sees two passages. */
async function preuvesDe(userId: string): Promise<{
  readonly ecrits: ReadonlySet<string>;
  readonly gestes: (module: ModuleId) => ReadonlyMap<string, boolean>;
  readonly epreuves: ReadonlyMap<ModuleId, EpreuveDuModule>;
}> {
  const epreuves = await lireEpreuves(userId);
  return {
    ecrits: new Set((await preuvesEcrites(userId, epreuves)).keys()),
    gestes: (m) => new Map([...(epreuves.get(m)?.gestes ?? [])].map(([o, le]) => [o, le !== null])),
    epreuves,
  };
}

/** The questions a series of the module may hold: its test, then the cases a later passage of the exam draws from. */
export async function questionsDuTest(module: ModuleId): Promise<readonly QuestionDuTest[]> {
  const [test, reserve] = await Promise.all([
    lireBanque('banque-tests', module),
    casDeLEpreuve(module),
  ]);
  return [
    ...test.filter((q) => servable(q)),
    ...reserve.filter((q) => servable(q)).map((q) => ({ ...q, reserve: true as const })),
  ];
}

/** The verdict of each objective the served cards of this module carry, for this member. */
export async function lireControleDuModule(
  userId: string,
  module: ModuleId,
  lecons: readonly Lecon[],
): Promise<readonly VerdictObjectif[]> {
  const objectifs = objectifsDuControle(module, lecons);
  if (objectifs.length === 0) return [];
  const [questions, lignes, preuves] = await Promise.all([
    questionsDuTest(module),
    lignesDuModule(userId, module),
    preuvesDe(userId),
  ]);
  return verdictsDuControle({
    objectifs,
    questionsDuTest: questions,
    lignes: sansLesRetenues(lignes, preuves.epreuves),
    ecrits: preuves.ecrits,
    gestes: preuves.gestes(module),
  });
}

/**
 * The window of his last test of the module (the gain of the moment): its first and last answer ; null when he never tried. An
 * exam goes on after its questions, and what its gestures win is dated at its last act: the window goes that far.
 */
export async function lireBornesDuTest(
  userId: string,
  module: ModuleId,
): Promise<{ readonly debut: Date; readonly fin: Date } | null> {
  const [questions, lignes, epreuves] = await Promise.all([
    questionsDuTest(module),
    lignesDuModule(userId, module),
    lireEpreuves(userId),
  ]);
  const serie = bornesDeLaDerniereSerie(questions, sansLesRetenues(lignes, epreuves));
  const epreuve = epreuves.get(module);
  if (!epreuve?.finie) return serie;
  const debut = epreuve.finie.sansQuestions ? epreuve.depuis : serie?.debut;
  return debut ? { debut, fin: epreuve.finie.le } : serie;
}

/**
 * The recalls of the check for the reviews: for each module, the notions of each objective
 * « acquis » and the date of the test that proved it. His attempts come from the caller, already read.
 */
export async function lireRappelsDuControle(
  userId: string,
  modules: readonly ModuleId[],
  lignes: readonly LigneRevision[],
): Promise<readonly RappelDuControle[]> {
  const { ecrits, gestes, epreuves } = await preuvesDe(userId);
  const libres = sansLesRetenues(lignes, epreuves);
  const parModule = await Promise.all(
    modules.map(async (m) => {
      const objectifs = objectifsDuControle(
        m,
        (await cartesServies(m)).map((c) => c.lecon),
      );
      if (objectifs.length === 0) return [];
      const du = libres.filter((l) => l.notionId.startsWith(`${m}.`));
      const verdicts = verdictsDuControle({
        objectifs,
        questionsDuTest: await questionsDuTest(m),
        lignes: du,
        ecrits,
        gestes: gestes(m),
      });
      return rappelsDuControle(objectifs, verdicts);
    }),
  );
  return parModule.flat();
}

/**
 * The line of the estimated length of a module (`ligneDureeEstimee`), from its served cards (read here
 * when the caller has none) and the questions he meets: the before-test, the test, QUESTIONS_PAR_VIDEO at most on each
 * principal video. The rest of the video bank waits for the reviews, and was counted as if he answered it whole. Null,
 * no line.
 */
export async function lireLigneDuree(
  module: ModuleId,
  cartes: readonly CarteServie[],
): Promise<string | null> {
  const lues = cartes.length > 0 ? cartes : await cartesServies(module);
  const [tests, questions, avant] = await Promise.all([
    lireBanque('banque-tests', module),
    lireBanque('banque-questions', module),
    idsDeLAvantTest(module),
  ]);
  const surLesVideos = moduleParcours(module)
    .videos.filter((v) => v.role === 'principale')
    .map((v) => questions.filter((q) => q.ancre?.videoId === v.vimeoId && servable(q)).length)
    .reduce((total, n) => total + Math.min(n, QUESTIONS_PAR_VIDEO), 0);
  const { mots, questionsLibres } = mesureDuCours(
    module,
    lues.map((c) => c.lecon),
  );
  return ligneDureeEstimee(moduleParcours(module), {
    mots,
    questionsLibres,
    questionsAChoix: avant.length + tests.filter((q) => servable(q)).length + surLesVideos,
  });
}
