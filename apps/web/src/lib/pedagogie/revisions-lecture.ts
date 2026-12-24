import 'server-only';

import { db } from '@/lib/db';
import {
  lireBanque,
  lireReserve,
  servable,
  type FamilleServie,
  type ItemBanque,
  type ItemCas,
} from '@/lib/pedagogie/banques';
import { lireRappelsDuControle } from '@/lib/pedagogie/controle-lecture';
import { graineMelange } from '@/lib/pedagogie/empreinte';
import { retenuesDesRevisions } from '@/lib/pedagogie/epreuve/questions';
import { cleCarte, tentativeDepuisLigne } from '@/lib/pedagogie/evenements';
import { lireJournal, refusAdaptationDe } from '@/lib/pedagogie/faits';
import {
  imagesDesQuestions,
  posable,
  type ImageServie,
  type ImagesServies,
} from '@/lib/pedagogie/images-questions';
import { cartesServies } from '@/lib/pedagogie/lecons';
import type { Melange } from '@/lib/pedagogie/melange-options';
import { PUBLICATION, type ModuleId } from '@/lib/pedagogie/parcours';
import type { LieuRevision } from '@/lib/pedagogie/pourquoi-revient';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import {
  PREFIXE_REVISION,
  revisionsDues,
  type LigneRevision,
  type RevisionDue,
} from '@/lib/pedagogie/revisions';

/** One servable item of a bank of a published module, with where it is asked. Server side only: it holds the answer. */
export type QuestionLue = { readonly module: ModuleId } & (
  | { readonly famille: FamilleServie; readonly item: ItemBanque }
  | { readonly famille: 'banque-cas'; readonly item: ItemCas }
);

/** A question due, with what the page, the action and the « why now » line need. Server side only. */
export type RevisionLue = RevisionDue &
  QuestionLue & {
    /** Where his cited line was answered ; null when its question left the bank (the fallback sentence), or without line. */
    readonly lieu: LieuRevision | null;
    /** The statement of the question of his cited line, read by its id ; null when it left the bank. */
    readonly motifEnonce: string | null;
    /** The order its options are shown in, from the rows already read here (melange-options.ts). */
    readonly melange: Melange;
    /** The capture drawn above its statement ; undefined, no image. */
    readonly image?: ImageServie | undefined;
  };

/**
 * The servable items of the two banks of each published module, as the test and the video serve them (`lireBanque`:
 * an item anchored in an archived video is never read ; `servable`: two options at least), then the cases of its reserve,
 * which only the reviews ask. A resent answer finds its case here too.
 */
export async function questionsDesRevisions(): Promise<readonly QuestionLue[]> {
  const parModule = await Promise.all(
    [...PUBLICATION].map(async (m) => {
      const [tests, questions, reserve] = await Promise.all([
        lireBanque('banque-tests', m),
        lireBanque('banque-questions', m),
        lireReserve(m),
      ]);
      return [
        ...tests.map((item) => ({ module: m, famille: 'banque-tests' as const, item })),
        ...questions.map((item) => ({ module: m, famille: 'banque-questions' as const, item })),
        ...reserve.map((item) => ({ module: m, famille: 'banque-cas' as const, item })),
      ].filter((q) => servable(q.item));
    }),
  );
  return parModule.flat();
}

/** His choice as the row keeps it (a JSON list of option texts since A12) ; anything else is no choice. */
function choixLu(brut: unknown): readonly string[] | null {
  return Array.isArray(brut) && brut.length > 0 && brut.every((c) => typeof c === 'string')
    ? (brut as string[])
    : null;
}

/**
 * The questions due for this member now (`revisionsDues`): his attempts at the published modules, the two banks and the
 * reserve, the cards he crossed, his refusal (`adaptationRefused`), the server clock given by the caller.
 * `derniereCarte`: only those of the last card he finished, by the same rule and within the same two a day.
 */
export async function lireRevisionsDues(
  userId: string,
  maintenant: Date,
  derniereCarte = false,
): Promise<readonly RevisionLue[]> {
  const modules = [...PUBLICATION];
  if (modules.length === 0) return [];
  const [refus, questions, retenues, toutes] = await Promise.all([
    refusAdaptationDe(userId),
    questionsDesRevisions(),
    retenuesDesRevisions(userId, modules),
    db.learningQuizAttempt.findMany({
      where: { userId, OR: modules.map((m) => ({ notionId: { startsWith: `${m}.` } })) },
      select: {
        itemId: true,
        notionId: true,
        seriesId: true,
        reussie: true,
        binaire: true,
        contexteNeuf: true,
        ordre: true,
        answeredAt: true,
        choix: true,
        certitude: true,
        piege: true,
      },
    }),
  ]);
  const parId = new Map(questions.map((q) => [q.item.id, q] as const));
  // An exam under way says nothing of his answers yet: neither cited nor counted here, and none of its questions is asked. One
  // that comes back keeps the questions of its next passage: a review would hand them to him corrected.
  const lignes = toutes.filter((l) => !retenues.series.has(l.seriesId));
  const deLEpreuve = new Set([
    ...retenues.questions,
    ...toutes.flatMap((l) => (retenues.series.has(l.seriesId) ? [l.itemId] : [])),
  ]);
  const siennes = lignes.map(
    (l): LigneRevision => ({
      ...tentativeDepuisLigne(l),
      notionId: l.notionId,
      seriesId: l.seriesId,
      choix: choixLu(l.choix),
      piege: l.piege,
    }),
  );
  const [controles, { lues, derniere }, images] = await Promise.all([
    refus ? [] : rappelsLus(userId, modules, siennes),
    refus ? AUCUNE_LUE : notionsLues(userId, modules),
    refus ? new Map<ModuleId, ImagesServies>() : imagesDesRevisions(modules, questions),
  ]);
  // A review never asks a question without its image, another one of the notion takes its place. Its notion keeps it all
  // the same: left out of the lists, its reserve would look empty and a question of the test would be given away.
  const posables = new Set<ItemBanque>(
    questions
      .filter(
        (q) => !deLEpreuve.has(q.item.id) && posable(q.item, images.get(q.module) ?? new Map()),
      )
      .map((q) => q.item),
  );
  const dues = revisionsDues({
    refus,
    maintenant,
    questions: questions.flatMap((q) => (q.famille === 'banque-cas' ? [] : [q.item])),
    reserve: questions.flatMap((q) => (q.famille === 'banque-cas' ? [q.item] : [])),
    posable: (q) => posables.has(q),
    lignes: siennes,
    controles,
    lues,
    ...(derniereCarte ? { seulement: derniere } : {}),
  });
  return dues.flatMap((d) => {
    const q = parId.get(d.itemId);
    if (!q) return [];
    const cite = d.motif ? parId.get(d.motif.itemId) : undefined;
    const lieu: LieuRevision | null =
      !d.motif || !cite
        ? null
        : d.motif.seriesId.startsWith(PREFIXE_REVISION)
          ? 'revision'
          : cite.famille === 'banque-questions'
            ? 'video'
            : 'test';
    const melange = {
      graine: graineMelange(userId, d.itemId),
      essai: siennes.filter((l) => l.itemId === d.itemId).length,
    };
    const image = q.item.image ? images.get(q.module)?.get(q.item.image) : undefined;
    return [{ ...d, ...q, lieu, motifEnonce: cite?.item.enonce ?? null, melange, image }];
  });
}

/**
 * The drawable images of these questions, each read in its own module and kept under it: a question never shows the
 * capture of another module. None named, nothing is read.
 */
async function imagesDesRevisions(
  modules: readonly ModuleId[],
  questions: readonly QuestionLue[],
): Promise<ReadonlyMap<ModuleId, ImagesServies>> {
  return new Map(
    await Promise.all(
      modules.map(
        async (m) =>
          [
            m,
            await imagesDesQuestions(
              m,
              questions.flatMap((q) => (q.module === m ? [q.item] : [])),
            ),
          ] as const,
      ),
    ),
  );
}

type NotionsLues = {
  readonly lues: ReadonlyMap<string, Date>;
  /** The notions of the last card he finished. */
  readonly derniere: ReadonlySet<string>;
};
const AUCUNE_LUE: NotionsLues = { lues: new Map(), derniere: new Set() };

/**
 * The notions of the served cards he crossed (the completion of a card, `cleCarte`), each with the server time
 * of the first one he crossed. A failed read is reported and the reviews go on without them.
 */
async function notionsLues(userId: string, modules: readonly ModuleId[]): Promise<NotionsLues> {
  const lues = new Map<string, Date>();
  try {
    const franchies = new Map<string, Date>();
    for (const l of await lireJournal(userId))
      if (l.kind === 'unite_completee' && l.unitKey) franchies.set(l.unitKey, l.premier);
    // The cards of a module are read only once he crossed one of them.
    const commences = modules.filter((m) =>
      [...franchies.keys()].some((k) => k.startsWith(cleCarte(m, ''))),
    );
    const cartes = await Promise.all(
      commences.map(async (m) => (await cartesServies(m)).map((c) => ({ m, lecon: c.lecon }))),
    );
    let derniere: { readonly le: Date; readonly notions: readonly string[] } | null = null;
    for (const { m, lecon } of cartes.flat()) {
      const le = franchies.get(cleCarte(m, lecon.carte));
      if (!le) continue;
      if (!derniere || le.getTime() >= derniere.le.getTime())
        derniere = { le, notions: lecon.notions };
      for (const notionId of lecon.notions) {
        const deja = lues.get(notionId);
        if (!deja || le.getTime() < deja.getTime()) lues.set(notionId, le);
      }
    }
    return { lues, derniere: new Set(derniere?.notions) };
  } catch (err) {
    rapporterErreur('formation.revisions.lues', err);
    return AUCUNE_LUE;
  }
}

/** The recalls of the check ; a failed read is reported and the reviews go on without them. */
async function rappelsLus(
  userId: string,
  modules: readonly ModuleId[],
  lignes: readonly LigneRevision[],
) {
  try {
    return await lireRappelsDuControle(userId, modules, lignes);
  } catch (err) {
    rapporterErreur('formation.revisions.controle', err);
    return [];
  }
}
