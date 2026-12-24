import 'server-only';

import { randomUUID } from 'node:crypto';

import { db } from '@/lib/db';

import { COPY, type CleCopy } from './copy';
import { niveauAlerte, type NiveauAlerte } from './detection';
import { assembler, CHOIX_NEUTRE } from './lecon/schema';
import { cartesServies } from './lecons';
import { MODULES } from './parcours';
import { productionDeLaCarte } from './question-libre';
import { rapporterErreur } from './rapport-erreur';
import { reponsesAllumees } from './reponse-eliott-reglage';
import { adresseCarte } from './vue-parcours';

/**
 * The owner answers what a member wrote, and the member reads it (`formation_echanges`, append-only). The one reader
 * and the one writer of that table, beside the member's export ; each function reads the setting first: off, nothing
 * is read and nothing is written.
 *
 * A member reaches an exchange through HIS answer only: every read of his starts from `userId`, the member of the
 * session. What waits for the owner is what a member asked him on purpose, never every text (product decision: a sorted
 * queue) ; he may answer any other text, and none is said to wait. No order depends on what a text says.
 */

/** The longest answer the owner sends, in characters. */
export const REPONSE_MAX = 4000;
const FILE_MAX = 50;
const DERNIERES_MAX = 10;

type LigneEchange = {
  readonly id: string;
  readonly genre: string;
  readonly cle: string;
  readonly texte: string | null;
  readonly createdAt: Date;
};
const LIGNE = { id: true, genre: true, cle: true, texte: true, createdAt: true } as const;
/** A member's text on the owner's page, and who wrote it. */
const SIENNE = {
  id: true,
  userId: true,
  moment: true,
  questionText: true,
  answerText: true,
  createdAt: true,
  user: { select: { firstName: true, lastName: true, email: true } },
} as const;
/** The order of the rows of one answer: the hour of the base, then the id. */
const DANS_L_ORDRE = [{ createdAt: 'asc' as const }, { id: 'asc' as const }];
const cleLue = (reponseId: string): string => `lue:${reponseId}`;

export type MotDEliott = { readonly id: string; readonly texte: string; readonly le: Date };
export type ReponseDEliott = MotDEliott & {
  /** An earlier version exists: the member reads the last one, and that it was corrected. */
  readonly corrigee: boolean;
  /** THIS version was shown to him. */
  readonly lue: boolean;
};

/** PURE: the rows of one answer, in their order. */
function lireEchange(lignes: readonly LigneEchange[]) {
  const mots = lignes.flatMap((l): MotDEliott[] =>
    l.genre === 'reponse' && l.texte !== null
      ? [{ id: l.id, texte: l.texte, le: l.createdAt }]
      : [],
  );
  const dernier = mots.at(-1);
  const reponse: ReponseDEliott | null = dernier
    ? {
        ...dernier,
        corrigee: mots.length > 1,
        lue: lignes.some((l) => l.genre === 'lue' && l.cle === cleLue(dernier.id)),
      }
    : null;
  return { mots, reponse, demandeLe: lignes.find((l) => l.genre === 'demande')?.createdAt ?? null };
}

export type EchangeDeLaCarte = {
  readonly sienne: string;
  /** The crisis level of his text, shown again: the help comes with it. */
  readonly niveau: NiveauAlerte | null;
  readonly demandee: boolean;
  readonly reponse: ReponseDEliott | null;
};

/** The exchange under his answer to the production of a card ; null when he has none stored. */
export async function echangeDeLaCarte(
  userId: string,
  questionKey: string,
): Promise<EchangeDeLaCarte | null> {
  if (!reponsesAllumees()) return null;
  const r = await db.formationFreeAnswer.findUnique({
    where: { userId_questionKey_moment: { userId, questionKey, moment: 'carte' } },
    select: { answerText: true, echanges: { orderBy: DANS_L_ORDRE, select: LIGNE } },
  });
  if (!r) return null;
  const { reponse, demandeLe } = lireEchange(r.echanges);
  return {
    sienne: r.answerText,
    niveau: niveauAlerte(r.answerText),
    demandee: demandeLe !== null,
    reponse,
  };
}

export type ReponseRecue = {
  readonly reponse: ReponseDEliott;
  readonly question: string;
  readonly sienne: string;
  /** Read only where his text is shown again: null when a card shows it, the card reads its own. */
  readonly niveau: NiveauAlerte | null;
  /** The card that shows it ; null for a text written elsewhere (or a card since withdrawn): read on the home. */
  readonly lien: { readonly href: string; readonly titre: string } | null;
};

/** Every answer the owner made to this member, the newest first. */
export async function reponsesRecues(userId: string): Promise<readonly ReponseRecue[]> {
  if (!reponsesAllumees()) return [];
  const lignes = await db.formationFreeAnswer.findMany({
    where: { userId, echanges: { some: { genre: 'reponse' } } },
    select: {
      questionKey: true,
      moment: true,
      questionText: true,
      answerText: true,
      echanges: { orderBy: DANS_L_ORDRE, select: LIGNE },
    },
  });
  const recues = await Promise.all(
    lignes.map(async (l): Promise<ReponseRecue[]> => {
      const { reponse } = lireEchange(l.echanges);
      if (!reponse) return [];
      const lien = l.moment === 'carte' ? await carteDeLaQuestion(l.questionKey) : null;
      return [
        {
          reponse,
          question: l.questionText,
          sienne: l.answerText,
          niveau: lien ? null : niveauAlerte(l.answerText),
          lien,
        },
      ];
    }),
  );
  return recues.flat().sort((a, b) => b.reponse.le.getTime() - a.reponse.le.getTime());
}

/** The card whose production is this question ; null when none served carries it, or when the course cannot be read. */
async function carteDeLaQuestion(
  questionKey: string,
): Promise<{ readonly href: string; readonly titre: string } | null> {
  const idModule = MODULES.find((m) => questionKey.startsWith(`${m}.`));
  if (!idModule) return null;
  try {
    const servie = (await cartesServies(idModule)).find(
      (c) =>
        productionDeLaCarte(idModule, assembler(c.lecon, CHOIX_NEUTRE))?.questionKey ===
        questionKey,
    );
    if (!servie) return null;
    const { carte } = servie.lecon;
    const titre = `carte.titre.${carte}`;
    return {
      href: adresseCarte(idModule, carte),
      titre: titre in COPY ? COPY[titre as CleCopy] : carte,
    };
  } catch (err) {
    rapporterErreur('formation.reponse-eliott.carte', err);
    return null;
  }
}

/** The member asks the owner to answer what he wrote in a card: once per answer, never once he was answered. */
export async function demanderAEliott(
  userId: string,
  questionKey: string,
): Promise<'faite' | 'absente'> {
  if (!reponsesAllumees()) return 'absente';
  const sienne = await db.formationFreeAnswer.findUnique({
    where: { userId_questionKey_moment: { userId, questionKey, moment: 'carte' } },
    select: { id: true, echanges: { where: { genre: 'reponse' }, take: 1, select: { id: true } } },
  });
  if (!sienne) return 'absente';
  if (sienne.echanges.length === 0)
    await db.formationEchange.createMany({
      data: [
        { userId, freeAnswerId: sienne.id, genre: 'demande', cle: 'demande', auteurId: userId },
      ],
      skipDuplicates: true,
    });
  return 'faite';
}

/** This version of the owner's answer was shown to him: written once. */
export async function marquerLue(userId: string, reponseId: string): Promise<void> {
  if (!reponsesAllumees()) return;
  const r = await db.formationEchange.findFirst({
    where: { id: reponseId, userId, genre: 'reponse' },
    select: { freeAnswerId: true },
  });
  if (!r) return;
  await db.formationEchange.createMany({
    data: [
      {
        userId,
        freeAnswerId: r.freeAnswerId,
        genre: 'lue',
        cle: cleLue(reponseId),
        auteurId: userId,
      },
    ],
    skipDuplicates: true,
  });
}

/**
 * The owner's words under one answer, a first time or as a correction (a new row, the ones before stay). The member is
 * read from the answer, never received. The same words again write nothing ; a key already used with OTHER words (the
 * reply of a first send was lost, he changed his text and sent the same form) takes a new key: his text is never
 * dropped in silence.
 */
export async function repondre({
  auteurId,
  freeAnswerId,
  cle,
  texte,
}: {
  auteurId: string;
  freeAnswerId: string;
  cle: string;
  texte: string;
}): Promise<'gardee' | 'absente'> {
  if (!reponsesAllumees()) return 'absente';
  const cible = await db.formationFreeAnswer.findFirst({
    // As his page: the one-touch pre-question is not the member's words, the sentence « si... alors » stays the
    // member's (nobody reads it there), and a deleted account has nobody to read.
    where: {
      id: freeAnswerId,
      moment: { notIn: ['pre', 'si-alors'] },
      user: { status: { not: 'deleted' } },
    },
    select: {
      userId: true,
      echanges: { where: { genre: 'reponse' }, orderBy: DANS_L_ORDRE, select: LIGNE },
    },
  });
  if (!cible) return 'absente';
  if (cible.echanges.at(-1)?.texte === texte) return 'gardee';
  const ligne = { userId: cible.userId, freeAnswerId, genre: 'reponse', texte, auteurId };
  const { count } = await db.formationEchange.createMany({
    data: [{ ...ligne, cle }],
    skipDuplicates: true,
  });
  if (count === 0) {
    const deja = await db.formationEchange.findUnique({
      where: { freeAnswerId_cle: { freeAnswerId, cle } },
      select: { texte: true },
    });
    if (deja?.texte !== texte)
      await db.formationEchange.createMany({ data: [{ ...ligne, cle: randomUUID() }] });
  }
  return 'gardee';
}

export type EchangeVuDEliott = {
  /** When the member asked him ; null when he did not. */
  readonly demandeLe: Date | null;
  /** Every version of his words, the last one is the one shown. */
  readonly mots: readonly MotDEliott[];
};

/** For the owner's page: the exchange of each of these answers that has one, by the answer's id. */
export async function echangesPourEliott(
  freeAnswerIds: readonly string[],
): Promise<ReadonlyMap<string, EchangeVuDEliott>> {
  const vus = new Map<string, EchangeVuDEliott>();
  if (!reponsesAllumees() || freeAnswerIds.length === 0) return vus;
  const lignes = await db.formationFreeAnswer.findMany({
    where: { id: { in: [...freeAnswerIds] }, echanges: { some: { genre: { not: 'lue' } } } },
    select: { id: true, echanges: { orderBy: DANS_L_ORDRE, select: LIGNE } },
  });
  for (const l of lignes) {
    const { mots, demandeLe } = lireEchange(l.echanges);
    vus.set(l.id, { mots, demandeLe });
  }
  return vus;
}

/** For the owner's page: what members asked him and he has not answered, the oldest first ; `suite`: more wait. */
export async function fileDEliott() {
  if (!reponsesAllumees()) return { demandes: [], suite: false };
  const lignes = await db.formationEchange.findMany({
    where: {
      genre: 'demande',
      freeAnswer: {
        user: { status: { not: 'deleted' } },
        echanges: { none: { genre: 'reponse' } },
      },
    },
    orderBy: DANS_L_ORDRE,
    take: FILE_MAX + 1,
    select: { createdAt: true, freeAnswer: { select: SIENNE } },
  });
  return {
    demandes: lignes.slice(0, FILE_MAX).map((l) => ({ le: l.createdAt, reponse: l.freeAnswer })),
    suite: lignes.length > FILE_MAX,
  };
}

/**
 * For the owner's page: the texts he answered or corrected last, the newest first. A request leaves the queue with his
 * answer, and the queue starts with the oldest: without these, the word to correct is the farthest of the page.
 */
export async function dernieresReponses() {
  if (!reponsesAllumees()) return [];
  const mots = await db.formationEchange.findMany({
    where: { genre: 'reponse', freeAnswer: { user: { status: { not: 'deleted' } } } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    // Each correction is a row too: read wider than shown.
    take: FILE_MAX,
    select: { freeAnswer: { select: SIENNE } },
  });
  return [...new Map(mots.map((m) => [m.freeAnswer.id, m.freeAnswer])).values()].slice(
    0,
    DERNIERES_MAX,
  );
}
