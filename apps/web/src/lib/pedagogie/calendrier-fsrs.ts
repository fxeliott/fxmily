/**
 * The adaptive calendar of the reviews: when a notion he knows comes back, from his own answers on it, replayed through
 * FSRS (`ts-fsrs`, pinned to one exact version). It has the shape of `parEchelle` (`calendrier.ts`) and takes its place
 * in the reviews only (`revisions.ts`, while CALENDRIER_ADAPTATIF holds, for the points his answers proved: a point he
 * read and never missed keeps the scale from its card); the accompaniment keeps the scale
 * (`etats.ts`, `rappelDu`). Nothing is stored: the card is rebuilt from his answers at each read, like every state of
 * the formation. No clock read: every date comes from his answers, or from `debut` when he has none.
 *
 * Kept from the scale on purpose: the grade of an answer (`noteDe`: « Je devine » is a miss), and the scale itself as
 * the fallback whenever the replay cannot give a valid date after his last answer, so that a notion never leaves the
 * reviews in silence (an invalid date compared to the clock is never due).
 */
import { createEmptyCard, fsrs, generatorParameters, Rating, type Card, type Grade } from 'ts-fsrs';

import { parEchelle, type Calendrier, type NoteReponse, type ReponseNotee } from './calendrier';
import { rapporterErreur } from './rapport-erreur';
import { INTERVALLE_MAX_JOURS, REGROUPEMENT_MS, RETENTION_VISEE } from './seuils';

/**
 * The settings, fixed. No fuzz: the date is the one of the model, never moved by a random spread (ts-fsrs seeds its
 * spread from the answers, so a spread date would repeat too: only exact dates tell). No short-term steps of minutes: a
 * notion is asked once a day at most. A ceiling, so that a notion he knows well still comes back several times a year
 * (ts-fsrs keeps Good one day past Hard, which the ceiling bounds: the longest gap is the ceiling plus one day).
 */
export const REGLAGES_FSRS = Object.freeze(
  generatorParameters({
    request_retention: RETENTION_VISEE,
    maximum_interval: INTERVALLE_MAX_JOURS,
    enable_fuzz: false,
    enable_short_term: false,
  }),
);

/** One engine for every call: its settings are fixed, nothing in it depends on the member. */
export const MOTEUR_FSRS = fsrs({ ...REGLAGES_FSRS });

/** A miss, right with a doubt, right and sure. Never Easy: a question with choices cannot tell it from sure. */
const GRADE: Readonly<Record<NoteReponse, Grade>> = {
  rate: Rating.Again,
  hesite: Rating.Hard,
  sur: Rating.Good,
};
const RANG_NOTE: Readonly<Record<NoteReponse, number>> = { rate: 0, hesite: 1, sur: 2 };

/** One review as FSRS reads it: the lowest grade of the answers given together, at the instant of the last of them. */
export type Revue = { note: NoteReponse; le: number };

const valide = (d: Date) => d instanceof Date && Number.isFinite(d.getTime());

/**
 * His answers, oldest first, as reviews: the answers closer than REGROUPEMENT_MS to the first of a group are one review
 * (a test of three questions on one notion is one review of it, not three on the same day).
 */
export function regrouper(reponses: readonly ReponseNotee[]): Revue[] {
  const revues: Revue[] = [];
  let ouverture = Number.NEGATIVE_INFINITY;
  for (const r of reponses) {
    const le = r.le.getTime();
    const courante = revues[revues.length - 1];
    if (courante && le - ouverture < REGROUPEMENT_MS) {
      if (RANG_NOTE[r.note] < RANG_NOTE[courante.note]) courante.note = r.note;
      courante.le = le;
    } else {
      revues.push({ note: r.note, le });
      ouverture = le;
    }
  }
  return revues;
}

/**
 * FSRS replayed on his answers. No answer (a notion « acquis » at the end of a module without a counted line of it):
 * the scale from `debut`, a normal case. A date that is not valid, or not after his last answer, or a library that
 * throws: the scale, and the error reported.
 */
export const parFsrs: Calendrier = (reponses, debut) => {
  if (reponses.length === 0) return parEchelle(reponses, debut);
  try {
    if (!reponses.every((r) => valide(r.le))) throw new RangeError('Invalid answer date');
    const revues = regrouper([...reponses].sort((a, b) => a.le.getTime() - b.le.getTime()));
    let carte: Card = createEmptyCard(new Date(revues[0]!.le));
    for (const r of revues) carte = MOTEUR_FSRS.next(carte, new Date(r.le), GRADE[r.note]).card;
    const due = carte.due;
    if (!valide(due) || due.getTime() <= revues[revues.length - 1]!.le)
      throw new RangeError('Invalid due date');
    return new Date(due.getTime());
  } catch (err) {
    rapporterErreur('formation.revisions.calendrier', err);
    return parEchelle(
      reponses.filter((r) => valide(r.le)),
      debut,
    );
  }
};
