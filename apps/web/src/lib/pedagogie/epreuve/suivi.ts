import 'server-only';

import { createHash } from 'node:crypto';

import { db } from '@/lib/db';

import { contenuGarde } from '../contenu-garde';
import { PREFIXE_EPREUVE } from '../controle';
import { cleDerivee } from '../empreinte';
import { cleEpreuve, EpreuveJoueeSchema, moduleDeLEpreuve } from '../evenements';
import type { ModuleId } from '../parcours';
import { rapporterErreur } from '../rapport-erreur';
import { EpreuveSchema, type Epreuve } from './contenu.ts';
import { gestesTenus, rejouer, type ActeGarde, type Passage, type Tirage } from './regles';

/**
 * The exam as the server keeps it: its markets, read whole here and nowhere else ; his passages, one row of the journal per
 * act, under a key made of the module, the passage and the rank of the act. The base holds one row per member and key, so an
 * act has one meaning whatever sends it: a reload, two tabs, the button of the browser that goes back, a request sent again.
 */

const FAMILLE = 'epreuve';

/** The exam of this module ; null when the course gives none (its test then stays as it was), or one the app cannot read. */
export async function lireEpreuve(module: ModuleId): Promise<Epreuve | null> {
  return contenuGarde(`${FAMILLE}:${module}`, async () => {
    const row = await db.formationContenu.findUnique({
      where: { family_contentKey: { family: FAMILLE, contentKey: module } },
      select: { body: true, retiredAt: true },
    });
    if (!row || row.retiredAt !== null) return null;
    const lu = EpreuveSchema.safeParse(row.body);
    if (!lu.success) rapporterErreur('formation.epreuve', new Error('epreuve illisible'));
    return lu.success ? lu.data : null;
  });
}

/** The key of one act: the same for every request that would write it. */
export const cleDeLActe = (module: ModuleId, passage: number, rang: number): string =>
  cleDerivee(cleEpreuve(module), `${passage}:${rang}`);

const hasard = (...parts: readonly (string | number)[]): string =>
  createHash('sha256').update(parts.join('|')).digest('hex');

/** `n` of these, those he has met the least first, then in an order that is his own. */
export function lesMoinsVus<T extends { readonly id: string }>(
  stock: readonly T[],
  n: number,
  vus: readonly string[],
  graine: string,
): readonly T[] {
  const fois = (id: string) => vus.filter((v) => v === id).length;
  return [...stock]
    .sort(
      (a, b) => fois(a.id) - fois(b.id) || (hasard(graine, a.id) < hasard(graine, b.id) ? -1 : 1),
    )
    .slice(0, n);
}

/** The markets of his next passage: never one he has met while there is another. */
export function tirer(
  epreuve: Epreuve,
  userId: string,
  module: ModuleId,
  vus: readonly string[],
): Tirage {
  const graine = `${userId}|${module}`;
  const [a, b] = lesMoinsVus(epreuve.matins, 2, vus, graine);
  return { matins: [a!, b!], instant: lesMoinsVus(epreuve.instants, 1, vus, graine)[0]! };
}

export interface PassageGarde {
  readonly n: number;
  readonly actes: readonly ActeGarde[];
  readonly tirage: Tirage;
  readonly passage: Passage;
  /** The server's hour of its last act. */
  readonly le: Date;
  /** The ids of its rows: the proof of a badge names them. */
  readonly lignes: readonly string[];
}

type Ligne = {
  readonly id?: string;
  readonly unitKey: string | null;
  readonly payload: unknown;
  readonly recordedAt: Date;
};

/** The rows of the exams of this member, every module together. */
export const lireLignes = (userId: string): Promise<readonly Ligne[]> =>
  db.learningEvent.findMany({
    where: { userId, kind: 'exercice_joue', unitKey: { startsWith: 'epreuve.' } },
    orderBy: { recordedAt: 'asc' },
    select: { id: true, unitKey: true, payload: true, recordedAt: true },
  });

/**
 * PURE: his passages of one module, each played again from its rows. A passage whose market has left the course, or whose rows
 * do not follow each other, is not one: the next one opens under the next number.
 */
export function passagesDe(
  epreuve: Epreuve,
  module: ModuleId,
  lignes: readonly Ligne[],
): { readonly passages: readonly PassageGarde[]; readonly prochain: number } {
  const parPassage = new Map<number, { l: Ligne; j: ReturnType<typeof lireJouee> & object }[]>();
  for (const l of lignes) {
    if (l.unitKey !== cleEpreuve(module)) continue;
    const j = lireJouee(l.payload);
    if (!j) continue;
    parPassage.set(j.passage, [...(parPassage.get(j.passage) ?? []), { l, j }]);
  }
  const passages: PassageGarde[] = [];
  for (const [n, rangees] of [...parPassage].sort(([a], [b]) => a - b)) {
    const actes = [...rangees].sort((a, b) => a.j.rang - b.j.rang);
    const premier = actes[0]!.j;
    const [m1, m2] = premier.matins.map((id) => epreuve.matins.find((m) => m.id === id));
    const instant = epreuve.instants.find((i) => i.id === premier.instant);
    if (!m1 || !m2 || !instant || actes.some((a, i) => a.j.rang !== i)) continue;
    const tirage: Tirage = { matins: [m1, m2], instant };
    const suite = actes.map((a) => a.j.acte);
    const joue = rejouer(suite, tirage);
    if (!joue) continue;
    passages.push({
      n,
      actes: suite,
      tirage,
      passage: joue.passage,
      le: new Date(Math.max(...actes.map((a) => a.l.recordedAt.getTime()))),
      lignes: actes.flatMap((a) => (a.l.id ? [a.l.id] : [])),
    });
  }
  return { passages, prochain: Math.max(-1, ...parPassage.keys()) + 1 };
}
function lireJouee(payload: unknown) {
  const lu = EpreuveJoueeSchema.safeParse(payload);
  return lu.success ? lu.data : null;
}

/** The markets he has already met, one entry a meeting ; a second morning he was never shown is not met. */
export const marchesVus = (passages: readonly PassageGarde[]): readonly string[] =>
  passages.flatMap((p) => [
    p.tirage.matins[0].id,
    ...(p.passage.matins.length > 1 ? [p.tirage.matins[1].id] : []),
    p.tirage.instant.id,
  ]);

/** The series his answers to the questions of a passage are kept under: the one he sent, named after its passage from the second. */
export const serieDuPassage = (n: number, serie: string): string =>
  n ? `${PREFIXE_EPREUVE}${n}.${serie}` : serie;

/**
 * The series of an exam under way: its questions sealed, its last act not written. Whether an answer of it is right is said
 * after that act and nowhere before it, so no reader of his answers takes this series: the check, the masteries, the reviews,
 * the corrections (CONTRAT-DONNEES.md, 3 ter, for the one exception, the copy of his data). Null when nothing is held back:
 * who had sent his questions before the exam existed has already read them corrected.
 */
function serieEnCours(passages: readonly PassageGarde[]): string | null {
  const p = passages.at(-1);
  return p && p.passage.etape !== 'fini' && p.passage.serie !== null
    ? serieDuPassage(p.n, p.passage.serie)
    : null;
}
export async function serieRetenue(userId: string, module: ModuleId): Promise<string | null> {
  const epreuve = await lireEpreuve(module);
  if (!epreuve) return null;
  return serieEnCours(passagesDe(epreuve, module, await lireLignes(userId)).passages);
}

/**
 * What the check of a module asks beside his questions, by objective: the hour its gestures were proven, null while they are
 * not. Read on his last FINISHED passage, as his questions are read on the last series that is not held back. Empty without
 * one: who finished the module before the exam existed loses nothing by opening it.
 */
export type GestesDuModule = ReadonlyMap<string, Date | null>;
export function gestesDesObjectifs(
  epreuve: Epreuve,
  passages: readonly PassageGarde[],
): GestesDuModule {
  const p = dernierFini(passages);
  if (!p) return new Map();
  const tenus = gestesTenus(p.passage, p.tirage);
  return new Map(
    Object.entries(epreuve.objectifs).map(([o, gestes]) => [
      o,
      gestes.every((g) => tenus[g]) ? p.le : null,
    ]),
  );
}

const dernierFini = (passages: readonly PassageGarde[]) =>
  passages.findLast((p) => p.passage.etape === 'fini');

/** A finished passage whose morning, instant and case are right: with its objectives, it is worth the badge. */
export interface GestesDuBadge {
  readonly le: Date;
  readonly evenements: readonly string[];
}

export interface EpreuveDuModule {
  /** The hour of his first act, in any passage. */
  readonly depuis: Date;
  readonly gestes: GestesDuModule;
  readonly badge: GestesDuBadge | null;
  /** His morning followed his plan: it says what he saw and what he decided, as a text of his would. */
  readonly matin: Date | null;
  /** The series no verdict is read on yet (`serieEnCours`). */
  readonly retenue: string | null;
  /** His last finished passage: the hour of its last act, and whether its questions were asked before the exam existed. */
  readonly finie: { readonly le: Date; readonly sansQuestions: boolean } | null;
}

/** The exams of this member, by module: what the check and the masteries read of them. */
export async function lireEpreuves(
  userId: string,
): Promise<ReadonlyMap<ModuleId, EpreuveDuModule>> {
  const lignes = await lireLignes(userId);
  const modules = new Set(lignes.flatMap((l) => moduleDeLEpreuve(l.unitKey) ?? []));
  const lus = await Promise.all(
    [...modules].map(async (module) => {
      const epreuve = await lireEpreuve(module);
      if (!epreuve) return null;
      const { passages } = passagesDe(epreuve, module, lignes);
      if (passages.length === 0) return null;
      const p = dernierFini(passages);
      const tenus = p ? gestesTenus(p.passage, p.tirage) : null;
      return [
        module,
        {
          depuis: lignes.find((l) => l.unitKey === cleEpreuve(module))!.recordedAt,
          gestes: gestesDesObjectifs(epreuve, passages),
          badge:
            p && tenus?.matin && tenus.instant && tenus.case
              ? { le: p.le, evenements: p.lignes }
              : null,
          matin: p && tenus?.matin ? p.le : null,
          retenue: serieEnCours(passages),
          finie: p ? { le: p.le, sansQuestions: p.passage.serie === null } : null,
        },
      ] as const;
    }),
  );
  return new Map(lus.filter((x) => x !== null));
}
