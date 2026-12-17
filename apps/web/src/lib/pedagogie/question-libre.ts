import { safeFreeText } from '@/lib/text/safe';

import { injectionDe } from './detection';
import { assembler, CHOIX_NEUTRE, type Lecon, type Noeud } from './lecon/schema';
import type { ModuleId } from './parcours';

/**
 * The free question of a card: its key, its moment, and the statement the server re-reads.
 *
 * contrat : `lecon/schema.ts` l.162-179 (`assembler`, the only way from a lesson to what a member
 * reads ; `CHOIX_NEUTRE` l.156, no adaptation in 06) ; brouillons 06 `lecons.ts` (`leconsDuModule`,
 * the served cards of a module) ; `carte/CarteLecon.tsx` (the card renders the block) and
 * `app/(pedagogie)/formation/actions.ts` (the action stores the answer): both derive the key HERE,
 * one source, so the key a member answers is the key the server finds.
 *
 * The statement is our content: the server reads it from the served card, never from the client.
 * Pure: no database, no clock ; the caller hands the lessons.
 */
/**
 * The moments of a free question, a list that only grows: a stored moment
 * keeps its meaning forever. `avant` and `apres` are the mirror of the module, his own words (`apres`
 * completes the step `question-libre`) ; `pre` is the one-touch pre-question of a card, an option and
 * never his words ; `carte` is the written production of a card, its proof. `unique` left
 * before any member row existed (the formation was still closed).
 */
export const MOMENTS_QUESTION = ['avant', 'pre', 'carte', 'apres'] as const;
export type MomentQuestion = (typeof MOMENTS_QUESTION)[number];
export const RE_QUESTION_KEY = /^[a-z0-9-]+\.[a-z0-9-]+$/;
export const QUESTION_KEY_MAX = 96;
export const ENONCE_MAX = 1000;

export const estMoment = (m: string): m is MomentQuestion =>
  (MOMENTS_QUESTION as readonly string[]).includes(m);

/**
 * The key and moment of a `question-libre` block: `<module>.<id>`, the `id` written in the block and
 * frozen with it ; `carte` when it names no `moment`. A key is never derived from the card's name: a
 * renamed or moved card keeps the answers of its questions. A block without `id` has no key (null):
 * its card is refused (`lecons.ts`, `question-key-missing`) and no answer can be stored for it.
 * Unchecked otherwise: see `questionValide`.
 */
export function cleQuestionLibre(
  module: ModuleId,
  attributs: Readonly<Record<string, string>>,
): { readonly questionKey: string; readonly moment: string } | null {
  const id = attributs['id'];
  if (!id) return null;
  return { questionKey: `${module}.${id}`, moment: momentDe(attributs) };
}

/** The moment of a `question-libre` block: the one it names, `carte` when it names none. */
export function momentDe(attributs: Readonly<Record<string, string>>): string {
  return attributs['moment'] ?? 'carte';
}

/**
 * The production of a card (moment `carte`) as `deposerProductionAction` finds it: its key,
 * its statement as stored, and its rank among the nodes, so the screen renders a field for THIS block only. The
 * grammar serves exactly one per card (`cartesProuvables`: `card-production-missing`, `card-production-duplicate`) ;
 * the card screen checks it again on what the member reads: none, two, a block without key or a statement the action
 * would refuse gives null, and the card is refused, so no field is ever shown whose text could not reach the server.
 */
export function productionDeLaCarte(
  module: ModuleId,
  noeuds: readonly Noeud[],
): { readonly questionKey: string; readonly enonce: string; readonly indice: number } | null {
  let production: { questionKey: string; enonce: string; indice: number } | null = null;
  let productions = 0;
  for (const [indice, n] of noeuds.entries()) {
    if (n.nature !== 'bloc' || n.bloc.type !== 'question-libre') continue;
    if (momentDe(n.bloc.attributs) !== 'carte') continue;
    productions += 1;
    const q = cleQuestionLibre(module, n.bloc.attributs);
    const enonce =
      q && questionValide(q.questionKey, q.moment, n.bloc.texte)
        ? enonceStockable(n.bloc.texte)
        : null;
    production = q && enonce ? { questionKey: q.questionKey, enonce, indice } : null;
  }
  return productions === 1 ? production : null;
}

/**
 * The answer of card 8 to « je disparais deux mois » comes back at each level, side by side with the
 * later answers. It is read by this key, frozen: a test turns red when it moves (renaming the block's id would orphan
 * every answer already given).
 */
export const CLE_TEST_DISPARITION = 'independance-education.le-test-de-la-disparition';

/**
 * Product decision (the chart link): the link alone, nothing else of the chart, and only on card 8. Beside the member's
 * answer to card 8, an optional link to his TradingView chart, kept under the same frozen key with this moment, and
 * given back with his words at each level. Only that question asks it. Its row is an address, never
 * an answer: it does not pass `safeFreeText` nor the detectors, and the accompaniment never reads it as words to answer
 * ; it leaves this moment out at the source, like the sentence `si-alors`.
 */
export const MOMENT_LIEN = 'lien';
export const lienDemande = (questionKey: string): boolean => questionKey === CLE_TEST_DISPARITION;
/**
 * A pasted link may carry spaces or invisible format characters at its ends (a
 * zero-width space, a direction mark, the wrapping of another app) that no sentence could name ; they are removed before
 * the guard judges it: the very family the guard refuses (`safe.ts`, `BIDI_AND_ZW_RE`), plus spaces and U+2060. Inside
 * the link the guard refuses them (`containsBidiOrZeroWidth`) ; U+2060 inside is encoded by the URL parser.
 */
export const lienSansBords = (lien: string): string =>
  lien.replace(
    /^[\s\u2060\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\u{e0000}-\u{e007f}]+|[\s\u2060\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\u{e0000}-\u{e007f}]+$/gu,
    '',
  );

/**
 * The first rule a question breaks, for the author of the card (one reason grouped three
 * rules), or null: a key outside its grammar or its width, an unknown moment, a statement empty or
 * longer than `ENONCE_MAX`.
 */
export function defautQuestion(
  questionKey: string,
  moment: string,
  enonce: string,
): 'cle' | 'moment' | 'longueur' | null {
  if (!RE_QUESTION_KEY.test(questionKey) || questionKey.length > QUESTION_KEY_MAX) return 'cle';
  if (!estMoment(moment)) return 'moment';
  if (enonce.length === 0 || enonce.length > ENONCE_MAX) return 'longueur';
  return null;
}

/** A key the action accepts, a known moment, a statement of 1 to `ENONCE_MAX` characters. */
export function questionValide(questionKey: string, moment: string, enonce: string): boolean {
  return defautQuestion(questionKey, moment, enonce) === null;
}

/**
 * The statement as the action stores it, or null when the action would refuse it: empty once
 * cleaned by `safeFreeText`, or carrying an injection structure. One rule for the card at load
 * (`lecons.ts`, `question-malformed`) and for the action at write.
 */
export function enonceStockable(enonce: string): string | null {
  const texte = safeFreeText(enonce);
  return texte && !injectionDe(texte).suspected ? texte : null;
}

/**
 * The statement of the served free question of this module whose key and moment are these, or null:
 * a key no served card carries, another moment, a block the card would refuse, another module.
 */
export function enonceServi(
  lecons: readonly Lecon[],
  module: ModuleId,
  questionKey: string,
  moment: string,
): string | null {
  for (const lecon of lecons) {
    if (lecon.module !== module) continue;
    for (const n of assembler(lecon, CHOIX_NEUTRE)) {
      if (n.nature !== 'bloc' || n.bloc.type !== 'question-libre') continue;
      const q = cleQuestionLibre(module, n.bloc.attributs);
      if (!q || q.questionKey !== questionKey || q.moment !== moment) continue;
      return questionValide(q.questionKey, q.moment, n.bloc.texte) ? n.bloc.texte : null;
    }
  }
  return null;
}

/**
 * The grammar of a pre-question block: its text is cut into lines at
 * `\n` or `\r\n`, each line trimmed, empty lines dropped ; the first remaining line is the statement,
 * every following line is one option, in order. The member touches one option: the action receives
 * its index and stores the text of the option read here, never a text of the client. Fewer than two
 * options: the card is refused at load (`lecons.ts`, `prequestion-options-missing`).
 */
export function optionsPre(texte: string): {
  readonly enonce: string;
  readonly options: readonly string[];
} {
  const [enonce = '', ...options] = texte
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '');
  return { enonce, options };
}
