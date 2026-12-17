import 'server-only';

import { db } from '@/lib/db';

import { empreinteEnonce } from './empreinte';
import { assembler, CHOIX_NEUTRE, type Lecon } from './lecon/schema';
import { OBJECTIFS } from './objectifs';
import { moduleParcours, type ModuleId } from './parcours';
import { cleQuestionLibre, enonceServi, enonceStockable, momentDe } from './question-libre';

/**
 * The opening of a module (REGLES « Ouverture d'un module, trois gestes sur un seul écran »): what the member
 * will know how to do (the observable objectives his served cards carry, never one no card carries), one sentence
 * of Eliott quoted with its minute (the first `citation` block of the served cards whose source is a principal video
 * of the module), and the free question « avant », skippable, kept for the mirror at the end. Read from the served
 * cards only: nothing here is written by the app, no text is invented, and a module whose cards carry none of the
 * three shows no opening.
 */

/** The source at the head of a citation block, `[<videoId> <m:ss>]`: the grammar of the card screen (bloc-citation.tsx). */
const RE_SOURCE = /^\[(\d{6,12}) ((?:\d{1,2}:)?\d{1,2}:\d{2})\]\s*/u;

export type CitationMinutee = {
  readonly parole: string;
  readonly videoId: string;
  /** The minute as the card wrote it, `m:ss` or `h:mm:ss`. */
  readonly temps: string;
};

export type QuestionAvant = {
  readonly questionKey: string;
  /** The statement as the action stores it (`enonceStockable`). */
  readonly enonce: string;
  /** Its fingerprint, computed exactly as `deposerQuestionLibreAction` checks it. */
  readonly enonceVu: string;
};

export type OuvertureModule = {
  readonly objectifs: readonly string[];
  readonly citation: CitationMinutee | null;
  readonly avant: QuestionAvant | null;
};

export const OUVERTURE_VIDE: OuvertureModule = { objectifs: [], citation: null, avant: null };

/** PURE: the opening read in the served cards of this module, in their order. */
export function ouvertureDuModule(module: ModuleId, lecons: readonly Lecon[]): OuvertureModule {
  const principales = new Set(
    moduleParcours(module)
      .videos.filter((v) => v.role === 'principale')
      .map((v) => v.vimeoId),
  );
  let citation: CitationMinutee | null = null;
  for (const lecon of lecons) {
    if (lecon.module !== module || citation) continue;
    for (const n of assembler(lecon, CHOIX_NEUTRE)) {
      if (n.nature !== 'bloc' || citation || n.bloc.type !== 'citation') continue;
      const source = RE_SOURCE.exec(n.bloc.texte);
      const parole = source ? n.bloc.texte.slice(source[0].length).trim() : '';
      if (source?.[1] && source[2] && parole && principales.has(source[1]))
        citation = { parole, videoId: source[1], temps: source[2] };
    }
  }
  return {
    objectifs: objectifsPortes(module, lecons).map((o) => o.contenu),
    citation,
    avant: questionDuMiroir(module, lecons, 'avant'),
  };
}

/**
 * One objective his served cards carry: its id (what the action stores) and the text the member reads (`texte` of
 * objectifs.ts ; the design text only on a module whose content check is red, `defautsDuContenu`).
 */
export type ObjectifPorte = { readonly id: string; readonly contenu: string };

/**
 * PURE: the objectives the served cards of this module carry, in their order, each once ; never one no
 * card carries (`situer-son-profil` today), never one of another module. The opening shows them, the self-assessment
 * of step 3 asks one evaluation for each, and `deposerAutoEvaluationAction` completes the step on exactly these.
 */
export function objectifsPortes(
  module: ModuleId,
  lecons: readonly Lecon[],
): readonly ObjectifPorte[] {
  const portes: ObjectifPorte[] = [];
  for (const lecon of lecons) {
    if (lecon.module !== module) continue;
    const o = OBJECTIFS.find((x) => x.id === lecon.objectif && x.module === module);
    if (o && !portes.some((p) => p.id === o.id))
      portes.push({ id: o.id, contenu: o.texte ?? o.contenu });
  }
  return portes;
}

/**
 * PURE: the first free question of the mirror at this moment (`avant`, the opening ; `apres`, L4C-4) in the
 * served cards, in their order, re-read exactly as `deposerQuestionLibreAction` re-reads it (`enonceServi`, then
 * `enonceStockable`, its fingerprint `empreinteEnonce`): a block the action would refuse is never shown.
 */
export function questionDuMiroir(
  module: ModuleId,
  lecons: readonly Lecon[],
  moment: 'avant' | 'apres',
): QuestionAvant | null {
  for (const lecon of lecons) {
    if (lecon.module !== module) continue;
    for (const n of assembler(lecon, CHOIX_NEUTRE)) {
      if (n.nature !== 'bloc' || n.bloc.type !== 'question-libre') continue;
      if (momentDe(n.bloc.attributs) !== moment) continue;
      const q = cleQuestionLibre(module, n.bloc.attributs);
      const servi = q ? enonceServi([lecon], module, q.questionKey, moment) : null;
      const enonce = servi === null ? null : enonceStockable(servi);
      if (q && enonce)
        return { questionKey: q.questionKey, enonce, enonceVu: empreinteEnonce(enonce) };
    }
  }
  return null;
}

/** Whether this member already stored his answer « avant » to this question (unique `[userId, questionKey, moment]`). */
export async function avantDejaRange(userId: string, questionKey: string): Promise<boolean> {
  const ligne = await db.formationFreeAnswer.findUnique({
    where: { userId_questionKey_moment: { userId, questionKey, moment: 'avant' } },
    select: { id: true },
  });
  return ligne !== null;
}
