import 'server-only';

import { db } from '@/lib/db';
import { safeFreeText } from '@/lib/text/safe';

import {
  idsDeLAvantTest,
  itemsDeLAvantTest,
  lireBanque,
  servable,
  type ItemBanque,
  type ItemServi,
} from './banques';
import { empreinteEnonce } from './empreinte';
import { PUBLICATION, type ModuleId } from './parcours';
import { enonceStockable, QUESTION_KEY_MAX, RE_QUESTION_KEY } from './question-libre';
import { derniereSerieDuTest } from './dernier-test';
import { etapesDuModule } from './vue-parcours';

/**
 * The before-test of a module: before its video, a few questions of its notion test, asked for nothing (no note, no
 * correction, no certitude, no hour of display). His choice is kept as a pre-question (`formation_free_answers`, moment
 * `pre`: the text of the option touched and the statement he saw), never as an attempt, so no notion, review, gain,
 * check nor screen before a call ever reads it. At the end of the module, it shows beside his answer to the same
 * question in his last test, judged at display on the bank served then, never kept.
 */

/** The key of his choice on one item: `<module>.avant-test-<id>`, one dot, beside the pre-questions of the cards. */
export const cleAvantTest = (module: ModuleId, itemId: string): string =>
  `${module}.avant-test-${itemId}`;

/**
 * The items of the before-test, whole, in the order of its row: for the action and the end, never sent as they are.
 * All or nothing: a module not published, no row, one id its test does not serve, whose key the contract cannot
 * hold, or whose question has several right answers (one option touched before could never be right, `choixJuste`),
 * and there is no before-test: the page stays as it was.
 */
export async function lireAvantTest(module: ModuleId): Promise<readonly ItemBanque[]> {
  if (!PUBLICATION.has(module)) return [];
  const ids = await idsDeLAvantTest(module);
  if (ids.length === 0) return [];
  const servis = new Map(
    (await lireBanque('banque-tests', module)).filter(servable).map((i) => [i.id, i] as const),
  );
  const uneSeuleBonne = (item: ItemBanque) =>
    !Array.isArray(item.reponse) || item.reponse.length === 1;
  const items = ids.flatMap((id) => {
    const item = servis.get(id);
    const cle = cleAvantTest(module, id);
    return item &&
      uneSeuleBonne(item) &&
      cle.length <= QUESTION_KEY_MAX &&
      RE_QUESTION_KEY.test(cle)
      ? [item]
      : [];
  });
  return items.length === ids.length ? items : [];
}

/** The fingerprint of a statement as the action compares it ; null when it cannot be stored. */
export function empreinteDAvant(enonce: string): string | null {
  const question = enonceStockable(enonce);
  return question ? empreinteEnonce(question) : null;
}

/** One question as the module screen hands it: the projection, the fingerprint of its statement, its number among all. */
export type QuestionDAvant = {
  readonly item: ItemServi;
  readonly enonceVu: string;
  readonly n: number;
};
export type AvantTestAPoser = {
  readonly total: number;
  readonly questions: readonly QuestionDAvant[];
};

/**
 * What the module screen asks before the video: the questions still without a choice, in the order of the row. Null (no
 * block): no before-test, the video step not open (done, or not reached), or every question has its choice.
 */
export async function avantTestAPoser(
  userId: string,
  module: ModuleId,
  ou: Parameters<typeof etapesDuModule>[1],
): Promise<AvantTestAPoser | null> {
  if (!etapesDuModule(module, ou).some((e) => e.type === 'video' && e.etat === 'ouverte'))
    return null;
  const servis = await itemsDeLAvantTest(module, userId, await lireAvantTest(module));
  if (servis.length === 0) return null;
  const rangees = await db.formationFreeAnswer.findMany({
    where: {
      userId,
      moment: 'pre',
      questionKey: { in: servis.map((i) => cleAvantTest(module, i.id)) },
    },
    select: { questionKey: true },
  });
  const faites = new Set(rangees.map((r) => r.questionKey));
  const questions = servis.flatMap((item, k) => {
    const enonceVu = empreinteDAvant(item.enonce);
    return faites.has(cleAvantTest(module, item.id)) || !enonceVu
      ? []
      : [{ item, enonceVu, n: k + 1 }];
  });
  return questions.length > 0 ? { total: servis.length, questions } : null;
}

/** One line of the end block: his choice before the video and his answer at the test, each judged at display. */
export type LigneAvantApres = {
  readonly itemId: string;
  readonly enonce: string;
  readonly avant: string;
  readonly avantJuste: boolean;
  readonly apres: string;
  readonly apresJuste: boolean;
};

/**
 * Whether this option is the right answer of the item as the bank serves it now, read as the test reads it: each value
 * of the answer names an option by its rank or its text, and one option named is right when it is the whole answer.
 */
export function choixJuste(item: ItemBanque, texte: string): boolean {
  // His choice is kept cleaned (`safeFreeText`, the action): each option is read cleaned the same way.
  const options = item.options.map((o) => safeFreeText(o));
  const valeurs = Array.isArray(item.reponse) ? item.reponse : [item.reponse];
  const bonnes = valeurs.map((v) =>
    typeof v === 'number' ? options[v] : item.options.includes(v) ? safeFreeText(v) : undefined,
  );
  return options.includes(texte) && bonnes.length === 1 && bonnes[0] === texte;
}

/** What a row of the test kept as his answer (`choix`, the texts of the options he named) ; null when it names none. */
function texteDuChoix(choix: unknown): string | null {
  const textes = Array.isArray(choix)
    ? choix.filter((t): t is string => typeof t === 'string')
    : typeof choix === 'string'
      ? [choix]
      : [];
  return textes.length > 0 ? textes.join(' ; ') : null;
}

/**
 * One line per question of the bank served now that has his choice before AND an answer in his last series, in the
 * order of the bank. A question withdrawn since has no line: nothing could judge it.
 */
export function avantApres(
  items: readonly ItemBanque[],
  avant: ReadonlyMap<string, string>,
  apres: ReadonlyMap<string, { readonly texte: string; readonly reussie: boolean }>,
): readonly LigneAvantApres[] {
  return items.flatMap((item) => {
    const a = avant.get(item.id);
    const b = apres.get(item.id);
    return a === undefined || !b
      ? []
      : [
          {
            itemId: item.id,
            enonce: item.enonce,
            avant: a,
            avantJuste: choixJuste(item, a),
            apres: b.texte,
            apresJuste: b.reussie,
          },
        ];
  });
}

/**
 * The end block: his choices before the video beside his answers in his last series of the notion test, the series
 * `correctionsDuDernierTest` reads (a review never counts as the test). Empty without a choice before, or without a
 * test tried.
 */
export async function lireAvantApres(
  userId: string,
  module: ModuleId,
): Promise<readonly LigneAvantApres[]> {
  const avant = await db.formationFreeAnswer.findMany({
    where: { userId, moment: 'pre', questionKey: { startsWith: cleAvantTest(module, '') } },
    select: { questionKey: true, answerText: true },
  });
  if (avant.length === 0) return [];
  const banque = await lireBanque('banque-tests', module);
  const serie = await derniereSerieDuTest(
    userId,
    module,
    banque.map((i) => i.id),
  );
  if (serie === null) return [];
  const lignes = await db.learningQuizAttempt.findMany({
    where: { userId, seriesId: serie },
    select: { itemId: true, reussie: true, choix: true },
  });
  const parCle = new Map(avant.map((r) => [r.questionKey, r.answerText] as const));
  const choixAvant = new Map(
    banque.flatMap((i) => {
      const texte = parCle.get(cleAvantTest(module, i.id));
      return texte ? [[i.id, texte] as const] : [];
    }),
  );
  const reponses = new Map(
    lignes.flatMap((l) => {
      const texte = texteDuChoix(l.choix);
      return texte === null ? [] : [[l.itemId, { texte, reussie: l.reussie }] as const];
    }),
  );
  return avantApres(banque.filter(servable), choixAvant, reponses);
}
