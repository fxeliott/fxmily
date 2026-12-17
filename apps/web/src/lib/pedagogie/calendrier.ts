/**
 * When a notion he knows comes back, for ONE member and ONE notion: computed from his own answers, never a date
 * shown, never stored. It decides WHEN and nothing else: whether he knows the notion stays the rule of `etats.ts`
 * (« acquise ») and of `controle.ts` (« acquis »). Pure: no I/O, no clock read.
 *
 * Two parts, kept apart on purpose. `noteDe` grades an answer, and any calendar reads that grade. `Calendrier` is what a
 * calendar is, and `calendrier` the default one: `parEchelle`, a scale of days, which needs no library. The reviews pass
 * their own (`revisions.ts`: the FSRS one of `calendrier-fsrs.ts` while CALENDRIER_ADAPTATIF holds, for the points his
 * answers proved), which receives
 * every counted answer, the ones before `debut` included ; the accompaniment keeps the scale (`etats.ts`, `rappelDu`).
 */
import type { Tentative } from './etats';
import { MS_PAR_JOUR, RAPPELS_JOURS, RAPPELS_SUITE_JOURS } from './seuils';

/** Missed, or right by guessing ; right with a doubt ; right and sure. */
export type NoteReponse = 'rate' | 'hesite' | 'sur';

/**
 * The grade of one answer. « Je devine » counts as a miss, even right: a grade that calls known what was guessed makes
 * every later gap too long. A row without certitude (older, or sent without it) reads as sure when right.
 */
export function noteDe(t: Pick<Tentative, 'reussie' | 'certitude'>): NoteReponse {
  if (!t.reussie || t.certitude === 'devine') return 'rate';
  return t.certitude === 'plutot' ? 'hesite' : 'sur';
}

/** One counted answer on the notion, graded. */
export type ReponseNotee = { readonly note: NoteReponse; readonly le: Date };

/**
 * The date from which the notion comes back: its counted answers, oldest first, and the day it was proven known. Every
 * calendar always gives one: a notion he knows never leaves the reviews for good.
 */
export type Calendrier = (reponses: readonly ReponseNotee[], debut: Date) => Date;

const JOURS: readonly number[] = [...RAPPELS_JOURS, ...RAPPELS_SUITE_JOURS];
/** The gap before each recall (2, 5, 14, 24, 45 days: the days 2, 7, 21, 45, 90), then the longest of the scale, again and again. */
const ECARTS_MS: readonly number[] = [
  ...JOURS.map((j, i) => j - (JOURS[i - 1] ?? 0)),
  Math.max(...JOURS),
].map((j) => j * MS_PAR_JOUR);
const DERNIER = ECARTS_MS.length - 1;

/**
 * The scale. A miss starts it again from that day. A right answer before its day proves nothing new: the date stays.
 * Right with a doubt, the same gap again, then, right with a doubt a second time at that gap, one step more: a member
 * always right and never sure is asked less and less often too. Right and sure, the first gap longer than the one he just
 * held: a member who answers right after a month away is not asked again five days later.
 */
export const parEchelle: Calendrier = (reponses, debut) => {
  let rang = 0;
  /** His last answer was right with a doubt, and left the gap as it was. */
  let doute = false;
  let depuis = debut.getTime();
  for (const r of reponses) {
    const tenu = r.le.getTime() - depuis;
    const avant = rang;
    // The answers up to the proof are the proof itself.
    if (r.le.getTime() <= debut.getTime()) continue;
    if (r.note === 'rate') rang = 0;
    else if (tenu < ECARTS_MS[rang]!) continue;
    else if (r.note === 'sur') while (rang < DERNIER && ECARTS_MS[rang]! <= tenu) rang++;
    else if (doute) rang = Math.min(DERNIER, rang + 1);
    doute = r.note === 'hesite' && rang === avant;
    depuis = r.le.getTime();
  }
  return new Date(depuis + ECARTS_MS[rang]!);
};

/** The default calendar: the scale, kept by the accompaniment and as the fallback of the adaptive one. */
export const calendrier: Calendrier = parEchelle;

/** The date from which a notion comes back, from his attempts in any order ; a two-option question never counts. */
export function revientLe(
  tentatives: readonly Tentative[],
  debut: Date,
  cal: Calendrier = calendrier,
): Date {
  const reponses = tentatives
    .filter((t) => !t.binaire)
    .sort((a, b) => a.le.getTime() - b.le.getTime() || a.ordre - b.ordre)
    .map((t) => ({ note: noteDe(t), le: t.le }));
  return cal(reponses, debut);
}
