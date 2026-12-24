import 'server-only';

import { z } from 'zod';

import { db } from '@/lib/db';

import {
  assembler,
  CHOIX_NEUTRE,
  LeconSchema,
  lireCarte,
  type Lecon,
  type Noeud,
} from './lecon/schema';
import { contenuGarde } from './contenu-garde';
import { injectionDe } from './detection';
import { moduleParcours, type ModuleId } from './parcours';
import { cleQuestionLibre, defautQuestion, enonceStockable, optionsPre } from './question-libre';

/**
 * Reading of the served cards of one module.
 *
 * contract: the loader `chargeur.mjs` (a card is the `FormationContenu` row of family `carte`, key
 * `<module>/<carte>`, body `{ texte }` holding the whole file, front-matter included ; a chapters
 * document is the row of family `chapitres`, key `<videoId>`) ; lecon/schema.ts (`lireCarte`,
 * `LeconSchema`, `assembler`) ; the cutting rule (one card per chapter, the cut comes from the
 * video) ; `question-libre.ts` (`cleQuestionLibre`, the one derivation of a free question key).
 *
 * A card is served whole or not at all: any defect throws `CarteRefusee` with the card id, and the
 * module is then not served (a missing chapter would break the chain silently).
 *
 * Order: the single source is the chapters document of the card's video (`chapitres/<videoId>`,
 * chapter `debutMs`, then `index`), because the cut comes from the video. The card only
 * NAMES its chapter in its front-matter (`chapitre: <index>`), a reference checked against that
 * document, never a position: no ordinal is stored in a slug or typed by hand.
 *
 * A free question is one per module: two blocks, in one card or in two, that
 * carry the same key and moment would share one stored answer, the statement of the first one
 * stored for the second and the second block always answered `already_answered`.
 */
export const RAISONS_REFUS = [
  'body-malformed',
  'front-matter-missing',
  'front-matter-malformed',
  'front-matter-unknown-key',
  'front-matter-duplicate-key',
  'front-matter-incomplete',
  'key-mismatch',
  'schema',
  'chapter-unknown',
  'chapter-duplicate',
  'question-duplicate',
  'question-key-missing',
  'question-key-reserved',
  'question-malformed',
  'question-statement-refused',
  'question-in-slot',
  'question-step-unserved',
  'card-production-missing',
  'card-production-duplicate',
  'card-prequestion-duplicate',
  'video-outside-module',
  'chapter-gap',
  'prequestion-options-missing',
] as const;
export type RaisonRefus = (typeof RAISONS_REFUS)[number];

export class CarteRefusee extends Error {
  readonly carteId: string;
  readonly raison: RaisonRefus;
  /** What exactly was refused, for the author of the card (the labels of the detector that judged). */
  readonly detail: string | null;
  constructor(carteId: string, raison: RaisonRefus, detail: string | null = null) {
    super(`card refused: ${carteId} (${raison}${detail ? `: ${detail}` : ''})`);
    this.name = 'CarteRefusee';
    this.carteId = carteId;
    this.raison = raison;
    this.detail = detail;
  }
}

/** One stored card, as the loader writes it. */
export type LigneCarte = {
  readonly contentKey: string;
  readonly moduleId: string | null;
  readonly body: unknown;
};

const CorpsSchema = z.strictObject({ texte: z.string() });
const ChapitresSchema = z.object({
  videoId: z.string(),
  chapitres: z.array(
    z.object({ index: z.number().int().min(1), debutMs: z.number().int().min(0) }),
  ),
});

/** Same front-matter pattern as `lireCarte`, which strips it: one grammar, two readers agree. */
const RE_FRONT = /^﻿?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const RE_LIGNE = /^([A-Za-z]+):[ \t]*(.*?)[ \t]*$/;
const CLES_FRONT = [
  'module',
  'carte',
  'videoId',
  'premiereDuModule',
  'notions',
  'objectif',
  'chapitre',
] as const;
type CleFront = (typeof CLES_FRONT)[number];

/**
 * Reads the front-matter as a closed list of `key: value` lines: an unknown key, a repeated key, a
 * malformed line or value is refused, never guessed. `notions` is an inline list `[a.b, a.c]` ;
 * `objectif` names an id of `OBJECTIFS` in the card's module, which `LeconSchema` checks.
 */
function lireFront(id: string, texte: string) {
  const m = RE_FRONT.exec(texte);
  if (!m) throw new CarteRefusee(id, 'front-matter-missing');
  const brut = new Map<CleFront, string>();
  for (const ligne of (m[1] ?? '').split(/\r?\n/)) {
    if (ligne.trim() === '') continue;
    const l = RE_LIGNE.exec(ligne);
    if (!l) throw new CarteRefusee(id, 'front-matter-malformed');
    const cle = l[1] as CleFront;
    if (!(CLES_FRONT as readonly string[]).includes(cle))
      throw new CarteRefusee(id, 'front-matter-unknown-key');
    if (brut.has(cle)) throw new CarteRefusee(id, 'front-matter-duplicate-key');
    brut.set(cle, l[2] ?? '');
  }
  for (const cle of CLES_FRONT)
    if (!brut.has(cle)) throw new CarteRefusee(id, 'front-matter-incomplete');
  const liste = /^\[(.*)\]$/.exec(brut.get('notions')!);
  const premiere = brut.get('premiereDuModule');
  const chapitre = brut.get('chapitre')!;
  const booleen = premiere === 'true' || premiere === 'false';
  if (!liste || !booleen || !/^[1-9][0-9]{0,2}$/.test(chapitre))
    throw new CarteRefusee(id, 'front-matter-malformed');
  const videoId = brut.get('videoId')!;
  return {
    module: brut.get('module')!,
    carte: brut.get('carte')!,
    videoId: videoId === 'null' ? null : videoId,
    premiereDuModule: premiere === 'true',
    notions: (liste[1] ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    objectif: brut.get('objectif')!,
    chapitre: Number(chapitre),
  };
}

/** One card row read as a lesson, validated whole by `LeconSchema`, with the chapter it names. */
export function lireLecon(ligne: LigneCarte): { readonly lecon: Lecon; readonly chapitre: number } {
  const id = ligne.contentKey;
  const corps = CorpsSchema.safeParse(ligne.body);
  if (!corps.success) throw new CarteRefusee(id, 'body-malformed');
  const { chapitre, ...front } = lireFront(id, corps.data.texte);
  if (front.module !== ligne.moduleId || `${front.module}/${front.carte}` !== id)
    throw new CarteRefusee(id, 'key-mismatch');
  let noeuds: Noeud[];
  try {
    noeuds = lireCarte(corps.data.texte);
  } catch {
    throw new CarteRefusee(id, 'body-malformed');
  }
  const lecon = LeconSchema.safeParse({ ...front, noeuds });
  if (!lecon.success) throw new CarteRefusee(id, 'schema');
  // The floor of `LeconSchema` (one node at least) counted outside the withdrawn
  // schemas, on the widest view (`CHOIX_NEUTRE`). Nothing is removed here, the stored card keeps them:
  // a card that would read empty is refused, and its module with it. A member who hides the optional
  // blocks may read it empty (a withdrawn schema and a why-block): this floor does not judge that.
  if (assembler(lecon.data, CHOIX_NEUTRE).length === 0)
    throw new CarteRefusee(id, 'schema', 'noeuds-hors-retires');
  return { lecon: lecon.data, chapitre };
}

/**
 * Orders the lessons of a module: by the rank of the card's video in the module's route
 * (`parcours.ts`, append-only ; module 5 serves two principal videos), then by the start of its
 * chapter in that video's chapters document, then by the chapter (the cut comes from the video).
 * A card without video is allowed in every module (card 9 of module 1):
 * its rank is the number of videos the module serves plus one, so it comes AFTER the cards cut from a
 * video, and among the cards without video `chapitre` is the rank, 1..n without a gap. One of them may open the
 * module: marked `premiereDuModule`, it comes before every video (what the first video takes for known). A module that
 * serves no video (module 3, product decision) thus orders its cards by `chapitre` alone. A
 * card cut from a satellite keeps the rank of its video in the route. Refused: a video outside the
 * module's route or archived, a chapter absent from that video's document, two cards on one chapter,
 * a gap in the ranks of the cards without video.
 */
export function ordonner(
  cartes: readonly { readonly lecon: Lecon; readonly chapitre: number }[],
  chapitres: ReadonlyMap<string, ReadonlyMap<number, number>>,
): Lecon[] {
  const pris = new Set<string>();
  const places = cartes.map(({ lecon, chapitre }) => {
    const id = `${lecon.module}/${lecon.carte}`;
    const servies = moduleParcours(lecon.module).videos.filter((v) => v.role !== 'archivee');
    let rang = lecon.premiereDuModule ? 0 : servies.length + 1;
    let debutMs = 0;
    if (lecon.videoId !== null) {
      rang = servies.findIndex((v) => v.vimeoId === lecon.videoId) + 1;
      if (rang === 0) throw new CarteRefusee(id, 'video-outside-module');
      const debut = chapitres.get(lecon.videoId)?.get(chapitre);
      if (debut === undefined) throw new CarteRefusee(id, 'chapter-unknown');
      debutMs = debut;
    }
    const cle = `${lecon.videoId}#${chapitre}`;
    if (pris.has(cle)) throw new CarteRefusee(id, 'chapter-duplicate');
    pris.add(cle);
    return { lecon, rang, debutMs, chapitre, id };
  });
  // Without a video, the chapter is the rank itself: a hole would hide a missing card.
  places
    .filter((p) => p.lecon.videoId === null)
    .sort((a, b) => a.chapitre - b.chapitre)
    .forEach((p, i) => {
      if (p.chapitre !== i + 1) throw new CarteRefusee(p.id, 'chapter-gap');
    });
  return places
    .sort((a, b) => a.rang - b.rang || a.debutMs - b.debutMs || a.chapitre - b.chapitre)
    .map((p) => p.lecon);
}

/**
 * Refuses a free question block without its frozen `id` (`question-key-missing`: a stored answer is
 * never keyed by the card's name, a renamed card would lose its answers), a block in an adaptation
 * slot (`question-in-slot`), a block the action would refuse (`question-malformed`: a key outside its
 * grammar, an unknown moment, a statement too long ; `question-statement-refused`: empty once
 * cleaned, or carrying an injection structure, its labels in `detail` ; served, the step could never
 * close), and the second
 * block of the module that carries a key and moment already seen. A module with cards whose
 * chain has a free question step and that serves none outside « avant » is refused too
 * (`question-step-unserved`: « avant » never completes the step). The key is derived where the card
 * and the action derive it (`cleQuestionLibre`), on what a member reads (`assembler` with the
 * neutral choice, as `enonceServi`).
 */
export function questionsUniques(module: ModuleId, lecons: readonly Lecon[]): void {
  const vues = new Set<string>();
  let apres = false;
  for (const lecon of lecons)
    for (const n of assembler(lecon, CHOIX_NEUTRE)) {
      if (n.nature !== 'bloc' || n.bloc.type !== 'question-libre') continue;
      const carte = `${module}/${lecon.carte}`;
      const q = cleQuestionLibre(module, n.bloc.attributs);
      if (!q) throw new CarteRefusee(carte, 'question-key-missing');
      // The before-test keeps its choices under <module>.avant-test-<item id>, moment pre (avant-test.ts,
      // `cleAvantTest`): a block of that prefix would cross them, and the end block would read it as a choice before.
      if (q.questionKey.startsWith(`${module}.avant-test-`))
        throw new CarteRefusee(carte, 'question-key-reserved');
      // In an adaptation slot, the question would be served to some members only, and the step would
      // never close for the others: a free question lives in the corps.
      if (n.bloc.attributs['fente']) throw new CarteRefusee(carte, 'question-in-slot');
      const defaut = defautQuestion(q.questionKey, q.moment, n.bloc.texte);
      if (defaut) throw new CarteRefusee(carte, 'question-malformed', defaut);
      // A pre-question is answered by a touch on one of its options, two at least.
      if (q.moment === 'pre' && optionsPre(n.bloc.texte).options.length < 2)
        throw new CarteRefusee(carte, 'prequestion-options-missing');
      if (!enonceStockable(n.bloc.texte)) {
        const labels = injectionDe(n.bloc.texte).matchedLabels;
        throw new CarteRefusee(carte, 'question-statement-refused', labels.join(',') || 'vide');
      }
      const cle = `${q.questionKey}#${q.moment}`;
      if (vues.has(cle)) throw new CarteRefusee(carte, 'question-duplicate');
      vues.add(cle);
      if (q.moment === 'apres') apres = true;
    }
  // Only « après » completes the step `question-libre` (« avant » and « pre » complete
  // nothing, « carte » completes its card): a module with cards that serves no « après » never closes it.
  const etape = moduleParcours(module).etapes.some((e) => e.type === 'question-libre');
  if (lecons.length > 0 && etape && !apres)
    throw new CarteRefusee(module, 'question-step-unserved');
}

/**
 * The proof of a card is its one written production (never optional), a free question at the
 * moment `carte` ; a card asks one pre-question at most. Applied to a module whose chain has a `carte` step ; counted
 * on what a member reads (`assembler`).
 */
export function cartesProuvables(module: ModuleId, lecons: readonly Lecon[]): void {
  if (!moduleParcours(module).etapes.some((e) => e.type === 'carte')) return;
  for (const lecon of lecons) {
    const moments = assembler(lecon, CHOIX_NEUTRE).flatMap((n) =>
      n.nature === 'bloc' && n.bloc.type === 'question-libre'
        ? [cleQuestionLibre(module, n.bloc.attributs)?.moment]
        : [],
    );
    const carte = `${module}/${lecon.carte}`;
    const productions = moments.filter((m) => m === 'carte').length;
    if (productions === 0) throw new CarteRefusee(carte, 'card-production-missing');
    if (productions > 1) throw new CarteRefusee(carte, 'card-production-duplicate');
    if (moments.filter((m) => m === 'pre').length > 1)
      throw new CarteRefusee(carte, 'card-prequestion-duplicate');
  }
}

/**
 * One served card and the hash of its stored row (`FormationContenu.hash`), read in the same query ; and the start of
 * its chapter in its video (the card a question anchored at a minute falls in), null for a card without video.
 */
export type CarteServie = {
  readonly lecon: Lecon;
  readonly hash: string;
  readonly debutMs?: number | null;
};

/**
 * The served cards of one module with their hash (step 6: the `contentHash` of the completion of a card is the hash of
 * the card served), in the order of the video cut ; throws on any refused card. Kept in memory for the version of the
 * published content (`contenu-garde.ts`), a refusal never kept.
 */
export async function cartesServies(module: ModuleId): Promise<readonly CarteServie[]> {
  return contenuGarde(`cartes:${module}`, () => lireCartesServies(module));
}

async function lireCartesServies(module: ModuleId): Promise<readonly CarteServie[]> {
  const lignes = await db.formationContenu.findMany({
    where: { moduleId: module, family: { in: ['carte', 'chapitres'] }, retiredAt: null },
    select: { family: true, contentKey: true, moduleId: true, body: true, hash: true },
    orderBy: { contentKey: 'asc' },
  });
  const chapitres = new Map<string, ReadonlyMap<number, number>>();
  for (const l of lignes) {
    if (l.family !== 'chapitres') continue;
    const doc = ChapitresSchema.safeParse(l.body);
    if (doc.success && doc.data.videoId === l.contentKey)
      chapitres.set(l.contentKey, new Map(doc.data.chapitres.map((c) => [c.index, c.debutMs])));
  }
  const hashes = new Map<Lecon, string>();
  const debuts = new Map<Lecon, number | null>();
  const cartes = lignes
    .filter((l) => l.family === 'carte')
    .map((l) => {
      const lue = lireLecon(l);
      hashes.set(lue.lecon, l.hash);
      const video = lue.lecon.videoId;
      debuts.set(
        lue.lecon,
        video === null ? null : (chapitres.get(video)?.get(lue.chapitre) ?? null),
      );
      return lue;
    });
  const lecons = ordonner(cartes, chapitres);
  questionsUniques(module, lecons);
  cartesProuvables(module, lecons);
  return lecons.map((lecon) => ({
    lecon,
    hash: hashes.get(lecon)!,
    debutMs: debuts.get(lecon) ?? null,
  }));
}

/** The served lessons of one module, in the order of the video cut ; throws on any refused card. */
export async function leconsDuModule(module: ModuleId): Promise<readonly Lecon[]> {
  return (await cartesServies(module)).map((c) => c.lecon);
}
