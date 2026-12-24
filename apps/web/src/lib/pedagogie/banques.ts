import 'server-only';

import { z } from 'zod';

import { db } from '@/lib/db';

import { contenuGarde } from './contenu-garde';
import { graineMelange } from './empreinte';
import { FAMILLES_DE_PIEGE } from './familles-de-piege';
import { lireGraphiqueDeQuestion, type GraphiqueServi } from './graphique';
import { imagesDesQuestions, posable, type ImageServie } from './images-questions';
import type { Melange } from './melange-options';
import { moduleParcours, type ModuleId } from './parcours';
import { rapporterErreur } from './rapport-erreur';

/**
 * Reading of the question banks of one module.
 *
 * contrat : `scripts/pedagogie/schemas/banque.schema.json` (item: id, notionId, claimId, forme,
 * enonce, options, reponse = index of the right option, explication string or null, ancre
 * {videoId, debutMs} or null, abstention) ; the loader (the `FormationContenu` row of family
 * `banque-questions` or `banque-tests`, key `<module>`) ; REGLES §8 quinquies ③ (correction,
 * explanation and timed pointer right AFTER the attempt, never before), §12 (a declared viewing
 * validates with a notion question answered right).
 *
 * One parse, two readers. `lireBanque` hands the whole items (answers included) to the actions, which
 * judge ; the projections hand a page `{ id, enonce, options, melange }` and nothing else (`melange`: the
 * seed of the order shown, melange-options.ts), so neither an answer nor an explanation reaches a member's
 * browser before the attempt. An item that names a capture of the course (`image`) carries it too, its
 * address, size and legend (images-questions.ts), and is withheld while it cannot be drawn. One that carries a chart
 * (`graphique`) hands the chart as the browser may have it (graphique.ts, `lireGraphiqueDeQuestion`). A retired, absent or
 * malformed bank reads as empty, and an item of another module is never read: the page shows the step in a named state
 * (`visionnage-indisponible`, `test-indisponible`), the action answers `unknown_item`.
 */
export const FAMILLES_BANQUE = ['banque-questions', 'banque-tests', 'banque-cas'] as const;
export type FamilleBanque = (typeof FAMILLES_BANQUE)[number];
/**
 * The banks the course serves: the video questions and the notion test. The reserve of cases (`banque-cas`) is
 * not one: only the reviews read it, by `lireReserve`, so no case ever reaches the test nor the questions of a video.
 */
export type FamilleServie = Exclude<FamilleBanque, 'banque-cas'>;

const Valeur = z.union([z.string(), z.number().int()]);
const ItemSchema = z.object({
  id: z.string().min(1),
  notionId: z.string(),
  enonce: z.string().min(1),
  options: z.array(z.string()),
  reponse: z.union([Valeur, z.array(Valeur)]),
  explication: z.string().nullable(),
  ancre: z.object({ videoId: z.string(), debutMs: z.number().int().min(0) }).nullable(),
  /** The capture its statement is read on. The loader refuses a malformed one: stored, it would empty the bank. */
  image: z.string().optional(),
  /** Its author says the statement stands without its image: asked all the same when the image is missing. */
  imageFacultative: z.boolean().optional(),
  /**
   * The chart its statement is read on, whole in the item, read here once for every screen ; null, it does not read, and the
   * item is left out of its bank (`duModule`). Never a reason to empty the bank.
   */
  graphique: z
    .unknown()
    .transform((g) => lireGraphiqueDeQuestion(g).servi)
    .optional(),
});
const BanqueSchema = z.object({ items: z.array(ItemSchema) });
/**
 * A case of the reserve: its level, and for each option the code of the wrong idea it catches (null for the right one).
 * A code is bounded as its column: a longer one would refuse the row of the answer that fell into it.
 */
const ItemCasSchema = ItemSchema.extend({
  difficulte: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  pieges: z.array(
    z
      .string()
      .max(64)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .nullable(),
  ),
  /**
   * The family of each trap (familles-de-piege.ts), never shown to him. The loader refuses a malformed list ;
   * stored all the same, it is dropped, and the case is still asked.
   */
  familles: z.array(z.enum(FAMILLES_DE_PIEGE).nullable()).optional().catch(undefined),
}).refine((i) => i.pieges.length === i.options.length);
const ReserveSchema = z.object({ items: z.array(ItemCasSchema) });

/** A whole bank item, answer and explanation included: server side only. */
export type ItemBanque = z.infer<typeof ItemSchema>;
/** A whole case of the reserve, its level and its traps included: server side only, the traps never shown. */
export type ItemCas = z.infer<typeof ItemCasSchema>;
/** What a page may hand a member: never `reponse`, never `explication`. */
export type ItemServi = {
  readonly id: string;
  readonly enonce: string;
  /** In the order of the bank: the rank of an option here is the one the answer sends back. */
  readonly options: readonly string[];
  /** The seed of the order the screen draws them in (melange-options.ts) ; none, the order of the bank. */
  readonly melange?: Melange | undefined;
  /** The capture drawn above the statement ; none, no image. */
  readonly image?: ImageServie | undefined;
  /** With its image only: the statement stands without it, its answer never waits for it. */
  readonly imageFacultative?: boolean | undefined;
  /** The chart drawn above the statement ; none, no chart. */
  readonly graphique?: GraphiqueServi | undefined;
};

/** The stored body of one module's bank ; null when it is absent or retired, which no schema reads. */
async function corpsDe(famille: FamilleBanque, module: ModuleId): Promise<unknown> {
  const row = await db.formationContenu.findUnique({
    where: { family_contentKey: { family: famille, contentKey: module } },
    select: { body: true, retiredAt: true },
  });
  return row && row.retiredAt === null ? row.body : null;
}

/** The items of this module the app may serve, in bank order. */
function duModule<T extends ItemBanque>(items: readonly T[], module: ModuleId): readonly T[] {
  // An item anchored in a video the module archived is never served: its correction would point to
  // a minute the formation never shows (module 3 since it opened without its video).
  const archivees = new Set(
    moduleParcours(module)
      .videos.filter((v) => v.role === 'archivee')
      .map((v) => v.vimeoId),
  );
  // Asked blind, a question read on a chart would write a wrong answer he does not deserve. The loader refuses a chart that
  // does not read ; stored all the same, its question is in no list (the test never waits for it), and that is reported.
  if (items.some((i) => i.graphique === null)) {
    const e = new Error('GraphiqueIllisibleError');
    e.name = 'GraphiqueIllisibleError';
    rapporterErreur('formation.graphiques', e);
  }
  return items.filter(
    (i) =>
      i.graphique !== null &&
      i.notionId.startsWith(`${module}.`) &&
      !(i.ancre && archivees.has(i.ancre.videoId)),
  );
}

/**
 * The items of one module's bank, whole, in bank order: for the actions, never for a page. Kept in memory for the
 * version of the published content (`contenu-garde.ts`): the bank only, never what a member made of it.
 */
export async function lireBanque(
  famille: FamilleServie,
  module: ModuleId,
): Promise<readonly ItemBanque[]> {
  return contenuGarde(`banque:${famille}:${module}`, async () => {
    const doc = BanqueSchema.safeParse(await corpsDe(famille, module));
    return doc.success ? duModule(doc.data.items, module) : [];
  });
}

/** The cases of one module's reserve, whole, in bank order: for the reviews only. Kept as `lireBanque`. */
export async function lireReserve(module: ModuleId): Promise<readonly ItemCas[]> {
  return contenuGarde(`banque:banque-cas:${module}`, async () => {
    const doc = ReserveSchema.safeParse(await corpsDe('banque-cas', module));
    return doc.success ? duModule(doc.data.items, module) : [];
  });
}

/**
 * The forms of the page are radio choices: an item with fewer than two options is not served. The
 * one rule of "served": the pages read it through `itemsDuTest`, the test action through this export
 * (a series is tried only when it answers exactly the served items).
 */
export const servable = (i: ItemBanque): boolean => i.options.length >= 2;

/**
 * How many answers of this member are kept for each of these items (none: absent). A failed read is reported and counts
 * none: the order shown then is the one of a first display, the question is never withheld.
 */
async function reponsesGardees(
  userId: string,
  items: readonly ItemBanque[],
): Promise<ReadonlyMap<string, number>> {
  if (items.length === 0) return new Map();
  try {
    const lignes = await db.learningQuizAttempt.groupBy({
      by: ['itemId'],
      where: { userId, itemId: { in: items.map((i) => i.id) } },
      _count: { _all: true },
    });
    return new Map(lignes.map((l) => [l.itemId, l._count._all] as const));
  } catch (err) {
    rapporterErreur('formation.melange', err);
    return new Map();
  }
}

/**
 * The projection: four fields, its image and its chart when it has one, named one by one, never a spread of the stored
 * item. An item whose image cannot be drawn is withheld (`posable`).
 */
export async function projeter(
  module: ModuleId,
  servis: readonly ItemBanque[],
  userId: string,
): Promise<readonly ItemServi[]> {
  const images = await imagesDesQuestions(module, servis);
  const items = servis.filter((i) => posable(i, images));
  const gardees = await reponsesGardees(userId, items);
  return items.map((i) => ({
    id: i.id,
    enonce: i.enonce,
    options: i.options,
    melange: { graine: graineMelange(userId, i.id), essai: gardees.get(i.id) ?? 0 },
    ...(i.image && images.has(i.image)
      ? {
          image: images.get(i.image),
          ...(i.imageFacultative ? { imageFacultative: true } : {}),
        }
      : {}),
    ...(i.graphique ? { graphique: i.graphique } : {}),
  }));
}

/**
 * The notion questions of a declared viewing: every servable item anchored in that video, in bank
 * order. The form asks them one at a time and moves to the next after a wrong answer, so the
 * explanation shown after an attempt never gives away the answer of the next one.
 */
export async function questionsDeVisionnage(
  module: ModuleId,
  videoId: string,
  userId: string,
): Promise<readonly ItemServi[]> {
  const items = await lireBanque('banque-questions', module);
  return projeter(
    module,
    items.filter((i) => i.ancre?.videoId === videoId && servable(i)),
    userId,
  );
}

/** The items of the notion test of the module, in bank order. */
export async function itemsDuTest(module: ModuleId, userId: string): Promise<readonly ItemServi[]> {
  return projeter(module, (await lireBanque('banque-tests', module)).filter(servable), userId);
}

/**
 * The before-test of a module (avant-test.ts): one row of the family `avant-test` per module, body `{ items: [id, ...] }`,
 * 1 to 6 ids of its `banque-tests`. Not a bank: the row names items, it holds none.
 */
export const FAMILLE_AVANT_TEST = 'avant-test';
const AvantTestSchema = z.object({ items: z.array(z.string().min(1)).min(1).max(6) });

/**
 * The ids its row names, in its order ; none when the row is absent, retired, malformed, or names one id twice. Kept as
 * `lireBanque`.
 */
export async function idsDeLAvantTest(module: ModuleId): Promise<readonly string[]> {
  return contenuGarde(`${FAMILLE_AVANT_TEST}:${module}`, async () => {
    const row = await db.formationContenu.findUnique({
      where: { family_contentKey: { family: FAMILLE_AVANT_TEST, contentKey: module } },
      select: { body: true, retiredAt: true },
    });
    const doc = AvantTestSchema.safeParse(row && row.retiredAt === null ? row.body : null);
    return doc.success && new Set(doc.data.items).size === doc.data.items.length
      ? doc.data.items
      : [];
  });
}

/**
 * The items of the before-test as a page may show them: the projection of the test (`projeter`, never an answer nor an
 * explanation). All or nothing: an item withheld (its image cannot be drawn), or one whose statement does not stand
 * without its image or its chart (the before-test draws none), and there is no before-test.
 */
export async function itemsDeLAvantTest(
  module: ModuleId,
  userId: string,
  items: readonly ItemBanque[],
): Promise<readonly ItemServi[]> {
  if (items.length === 0) return [];
  const servis = await projeter(module, items, userId);
  return servis.length === items.length &&
    servis.every((s) => !s.graphique && (!s.image || s.imageFacultative))
    ? servis
    : [];
}
