import 'server-only';

import { db } from '@/lib/db';

import { lireBanque, servable } from './banques';
import {
  bornesDeLaDerniereSerie,
  cleEcrite,
  mesureDuCours,
  objectifsDuControle,
  rappelsDuControle,
  verdictsDuControle,
  type QuestionDuTest,
  type RappelDuControle,
  type VerdictObjectif,
} from './controle';
import { tentativeDepuisLigne } from './evenements';
import type { Lecon } from './lecon/schema';
import { cartesServies, type CarteServie } from './lecons';
import { moduleParcours, type ModuleId } from './parcours';
import type { LigneRevision } from './revisions';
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

async function ecritsDe(userId: string): Promise<ReadonlySet<string>> {
  const lignes = await db.formationFreeAnswer.findMany({
    where: { userId },
    select: { questionKey: true, moment: true },
  });
  return new Set(lignes.map((l) => cleEcrite(l.questionKey, l.moment)));
}

async function questionsDuTest(module: ModuleId): Promise<readonly QuestionDuTest[]> {
  return (await lireBanque('banque-tests', module)).filter((q) => servable(q));
}

/** The verdict of each objective the served cards of this module carry, for this member. */
export async function lireControleDuModule(
  userId: string,
  module: ModuleId,
  lecons: readonly Lecon[],
): Promise<readonly VerdictObjectif[]> {
  const objectifs = objectifsDuControle(module, lecons);
  if (objectifs.length === 0) return [];
  const [questions, lignes, ecrits] = await Promise.all([
    questionsDuTest(module),
    lignesDuModule(userId, module),
    ecritsDe(userId),
  ]);
  return verdictsDuControle({ objectifs, questionsDuTest: questions, lignes, ecrits });
}

/** The first and last answer of his last test series of the module (the gain of the moment) ; null when he never tried. */
export async function lireBornesDuTest(
  userId: string,
  module: ModuleId,
): Promise<{ readonly debut: Date; readonly fin: Date } | null> {
  const [questions, lignes] = await Promise.all([
    questionsDuTest(module),
    lignesDuModule(userId, module),
  ]);
  return bornesDeLaDerniereSerie(questions, lignes);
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
  const ecrits = await ecritsDe(userId);
  const parModule = await Promise.all(
    modules.map(async (m) => {
      const objectifs = objectifsDuControle(
        m,
        (await cartesServies(m)).map((c) => c.lecon),
      );
      if (objectifs.length === 0) return [];
      const du = lignes.filter((l) => l.notionId.startsWith(`${m}.`));
      const verdicts = verdictsDuControle({
        objectifs,
        questionsDuTest: await questionsDuTest(m),
        lignes: du,
        ecrits,
      });
      return rappelsDuControle(objectifs, verdicts);
    }),
  );
  return parModule.flat();
}

/**
 * The line of the estimated length of a module (`ligneDureeEstimee`), from its served cards (read here
 * when the caller has none) and the servable questions of its two banks ; null, no line.
 */
export async function lireLigneDuree(
  module: ModuleId,
  cartes: readonly CarteServie[],
): Promise<string | null> {
  const lues = cartes.length > 0 ? cartes : await cartesServies(module);
  const [tests, questions] = await Promise.all([
    lireBanque('banque-tests', module),
    lireBanque('banque-questions', module),
  ]);
  const { mots, questionsLibres } = mesureDuCours(
    module,
    lues.map((c) => c.lecon),
  );
  return ligneDureeEstimee(moduleParcours(module), {
    mots,
    questionsLibres,
    questionsAChoix: [...tests, ...questions].filter((q) => servable(q)).length,
  });
}
