import 'server-only';

import { createHash } from 'node:crypto';

import { db } from '@/lib/db';

import { lireBanque, servable, type ItemBanque } from '../banques';
import { cleDerivee } from '../empreinte';
import { cleEpreuve, cleEtape } from '../evenements';
import { faitsDuMembre } from '../faits';
import { joursEntre } from '../maitrises';
import { OBJECTIFS } from '../objectifs';
import type { ModuleId } from '../parcours';
import { rapporterErreur } from '../rapport-erreur';
import type { Epreuve } from './contenu.ts';
import { epreuveGagnee } from './fin';
import { gestesTenus, type ActeGarde, type Tirage } from './regles';
import { casDeLEpreuve } from './reserve';
import {
  cleDeLActe,
  lesMoinsVus,
  lireEpreuve,
  lireLignes,
  marchesVus,
  passagesDe,
  serieDuPassage,
  tirer,
  type PassageGarde,
} from './suivi';

/** Where he stands with the exam of a module, read from his rows alone: nothing of it is ever told by the browser. */
export interface EtatDeLEpreuve {
  readonly statut:
    | 'questions' /** The questions of passage `n` wait for him. */
    | 'en-cours' /** Sealed: his morning, then the instant. */
    | 'demain' /** Finished today, not won: the next passage opens tomorrow, on other markets. */
    | 'reussie';
  readonly n: number;
  readonly epreuve: Epreuve;
  readonly tirage: Tirage;
  /** The passage as its acts made it ; null before the first one. */
  readonly garde: PassageGarde | null;
  /** While the questions of a later passage wait: the passage before, not won. Its end stays readable until he begins. */
  readonly precedent: PassageGarde | null;
  /** The questions of this passage, answers included: server side only. Null once they are sealed. */
  readonly questions: readonly ItemBanque[] | null;
}

type Reponse = { readonly itemId: string; readonly answeredAt: Date };

/**
 * PURE: the questions of a passage after the first. By objective, as many as the first test asked on it, taken in the reserve
 * then in the test, those he has met the least first. Read on what he had answered before the last act of the passage before,
 * so nothing he does since moves a question under his eyes.
 */
export function questionsTirees(o: {
  readonly module: ModuleId;
  readonly test: readonly ItemBanque[];
  readonly reserve: readonly ItemBanque[];
  readonly reponses: readonly Reponse[];
  readonly avant: Date;
  readonly graine: string;
}): readonly ItemBanque[] {
  const vus = o.reponses
    .filter((r) => r.answeredAt.getTime() <= o.avant.getTime())
    .map((r) => r.itemId);
  const compte = (i: ItemBanque) => servable(i) && i.options.length > 2;
  const choisies = OBJECTIFS.filter((x) => x.module === o.module).flatMap((x) => {
    const porte = (i: ItemBanque) => compte(i) && x.notions.includes(i.notionId);
    const n = o.test.filter(porte).length;
    // `lesMoinsVus` keeps the order of its stock between two cases seen as often only by its seed: a question of the test
    // counts as met once more, so a case never seen always comes before it.
    const stock = [...o.reserve.filter(porte), ...o.test.filter(porte)];
    return lesMoinsVus(stock, n, [...vus, ...o.test.map((i) => i.id)], o.graine);
  });
  return lesMoinsVus(choisies, choisies.length, [], `${o.graine}|ordre`);
}

/** The state of his exam ; null when the course gives this module none. */
export async function lireEtatDeLEpreuve(
  userId: string,
  module: ModuleId,
  maintenant: Date = new Date(),
): Promise<EtatDeLEpreuve | null> {
  const epreuve = await lireEpreuve(module);
  if (!epreuve) return null;
  const { passages, prochain } = passagesDe(epreuve, module, await lireLignes(userId));
  const dernier = passages.at(-1) ?? null;
  if (dernier) {
    const garde = {
      epreuve,
      tirage: dernier.tirage,
      garde: dernier,
      precedent: null,
      n: dernier.n,
      questions: null,
    };
    if (dernier.passage.etape !== 'fini') return { ...garde, statut: 'en-cours' };
    if (await badgeGagne(userId, module, dernier)) return { ...garde, statut: 'reussie' };
    if (joursEntre(dernier.le, maintenant) < 1) return { ...garde, statut: 'demain' };
  }
  const tirage = tirer(epreuve, userId, module, marchesVus(passages));
  const neuf = { epreuve, tirage, garde: null, precedent: dernier, n: prochain };
  if (prochain > 0) {
    const questions = await questionsDuPassage(userId, module, prochain, dernier);
    return { ...neuf, statut: 'questions', questions };
  }
  // His questions were sent before the exam existed: they stay sealed, his morning waits.
  const { actes } = await faitsDuMembre(userId);
  if (actes[module]?.soumis.has('test-de-notion'))
    return { ...neuf, statut: 'en-cours', questions: null };
  return { ...neuf, statut: 'questions', questions: await lireBanque('banque-tests', module) };
}

/** The questions of passage `n`, drawn once the passage before it is over: the same at each reading. */
async function questionsDuPassage(
  userId: string,
  module: ModuleId,
  n: number,
  avant: PassageGarde | null,
): Promise<readonly ItemBanque[]> {
  const [test, reserve, reponses] = await Promise.all([
    lireBanque('banque-tests', module),
    casDeLEpreuve(module),
    db.learningQuizAttempt.findMany({
      where: { userId, notionId: { startsWith: `${module}.` } },
      select: { itemId: true, answeredAt: true },
    }),
  ]);
  return questionsTirees({
    module,
    test,
    reserve,
    reponses,
    avant: avant?.le ?? new Date(0),
    graine: createHash('sha256').update(`${userId}|${module}|${n}`).digest('hex'),
  });
}

/**
 * What his reviews leave alone. An exam under way: its series, no verdict of which is said yet. An exam that comes back: the
 * questions already drawn for its next passage, which a review would hand him corrected. Before a first passage, nothing: no
 * review asks a question of the test before the test does.
 */
export async function retenuesDesRevisions(
  userId: string,
  modules: readonly ModuleId[],
): Promise<{ readonly series: ReadonlySet<string>; readonly questions: ReadonlySet<string> }> {
  const series = new Set<string>();
  const questions = new Set<string>();
  await Promise.all(
    modules.map(async (module) => {
      const epreuve = await lireEpreuve(module);
      if (!epreuve) return;
      const { passages, prochain } = passagesDe(epreuve, module, await lireLignes(userId));
      const dernier = passages.at(-1) ?? null;
      if (prochain === 0) return;
      if (dernier && dernier.passage.etape !== 'fini') {
        const { serie } = dernier.passage;
        if (serie !== null) series.add(serieDuPassage(dernier.n, serie));
        return;
      }
      if (dernier && (await badgeGagne(userId, module, dernier))) return;
      for (const q of await questionsDuPassage(userId, module, prochain, dernier))
        questions.add(q.id);
    }),
  );
  return { series, questions };
}

/**
 * His exam waits for him, at its questions or in the middle: the end of the module (`fin/[module]`) sends him there, since it
 * shows his answers corrected, which come after the last act and not before. A module without an exam never waits, nor does
 * one whose questions were sent before the exam existed: he has read them corrected, and his end of module stays open.
 */
export async function epreuveAttend(userId: string, module: ModuleId): Promise<boolean> {
  const e = await lireEtatDeLEpreuve(userId, module);
  if (e?.statut === 'questions') return e.n === 0;
  return e?.statut === 'en-cours' && e.garde !== null && e.garde.passage.serie !== null;
}

/**
 * The exam the home reminds him of: one not won, from the day after ; or its later passage, left in the middle. Never the first
 * passage (the step of his module leads to it), never the same day (the exam has just said « demain »). Read from his acts
 * alone: no question is drawn for a reminder.
 */
export interface EpreuveQuiRevient {
  readonly module: ModuleId;
  /** Its next passage is begun: he takes it up where he was. */
  readonly commencee: boolean;
}
export async function epreuveQuiRevient(
  userId: string,
  modules: readonly ModuleId[],
  maintenant: Date = new Date(),
): Promise<EpreuveQuiRevient | null> {
  const lignes = await lireLignes(userId);
  if (lignes.length === 0) return null;
  for (const m of modules) {
    const epreuve = await lireEpreuve(m);
    const p = epreuve ? passagesDe(epreuve, m, lignes).passages.at(-1) : undefined;
    if (!p) continue;
    if (p.passage.etape !== 'fini') {
      if (p.n > 0) return { module: m, commencee: true };
    } else if (joursEntre(p.le, maintenant) >= 1 && !(await badgeGagne(userId, m, p)))
      return { module: m, commencee: false };
  }
  return null;
}

/** The badge as it is kept, or as this passage proves it (a gain not written yet is still his). */
async function badgeGagne(userId: string, module: ModuleId, p: PassageGarde): Promise<boolean> {
  const tenus = gestesTenus(p.passage, p.tirage);
  if (!tenus.matin || !tenus.instant || !tenus.case) return false;
  return epreuveGagnee(userId, module, p);
}

/** The journal row of one act, whole: its key, its markets, its hour, all from the server. */
export function ligneDeLActe(
  e: Pick<EtatDeLEpreuve, 'n' | 'tirage'>,
  userId: string,
  module: ModuleId,
  rang: number,
  acte: ActeGarde,
) {
  return {
    userId,
    eventKey: cleDeLActe(module, e.n, rang),
    kind: 'exercice_joue' as const,
    unitKey: cleEpreuve(module),
    objectifId: null,
    payload: {
      exercice: 'epreuve' as const,
      passage: e.n,
      rang,
      matins: [e.tirage.matins[0].id, e.tirage.matins[1].id] as [string, string],
      instant: e.tirage.instant.id,
      acte,
      version: 1 as const,
    },
    contentHash: null,
    occurredAt: new Date(),
  };
}

type Tentatives = NonNullable<Parameters<typeof db.learningQuizAttempt.createMany>[0]>['data'];

/**
 * The step of the module, done with the last act and not before: tried, even not won, it opens the next one. One key, whatever
 * the passage: one row.
 */
export const etapeFaite = (userId: string, module: ModuleId) => ({
  userId,
  eventKey: cleDerivee(cleEtape(module, 'test-de-notion'), 'epreuve'),
  kind: 'unite_completee' as const,
  unitKey: cleEtape(module, 'test-de-notion'),
  objectifId: null,
  payload: {},
  contentHash: null,
  occurredAt: new Date(),
});

/**
 * His questions sealed: the first act of the passage and his answers, in one transaction, or none of them. The key of the act is
 * the same whatever sends it, so of two tabs that send together one is kept, whole, and the other writes nothing at all.
 */
export async function sceller(
  e: EtatDeLEpreuve,
  userId: string,
  module: ModuleId,
  serie: string,
  tentatives: Tentatives,
): Promise<'ecrit' | 'deja' | 'panne'> {
  try {
    await db.$transaction(async (tx) => {
      await tx.learningEvent.create({
        data: ligneDeLActe(e, userId, module, 0, { type: 'questions', serie }),
      });
      await tx.learningQuizAttempt.createMany({ data: tentatives });
    });
    return 'ecrit';
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code === 'P2002') return 'deja';
    rapporterErreur('formation.write', err);
    return 'panne';
  }
}
