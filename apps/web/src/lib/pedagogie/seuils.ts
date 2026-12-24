/**
 * Named thresholds of the pedagogy module.
 *
 * contrat : REGLES §6 (never "acquired" on a single right answer), §8 ter (Progression, Adaptation),
 * §8 quinquies ③ (spaced recall, calibration, interleaving).
 *
 * Every threshold lives here once and is cited by its name: no number of these rules is written
 * anywhere else in `lib/pedagogie`. Nothing here is a percentage shown to a member (REGLES §6):
 * these values only feed pure functions that return a state or a type of proof.
 */

/** Distinct items of one notion inside the current run of right answers, to call it acquired (REGLES §6). */
export const LARGEUR_MIN = 3;

/** Window of the last attempts of one notion that the "to review" rule reads (REGLES §6). */
export const FENETRE_TENTATIVES = 3;

/** Failures inside the window that put a notion back to "to review" (REGLES §6). */
export const ECHECS_A_REVOIR = 2;

/**
 * Consecutive "to review" cycles on one notion after which the notion goes to Eliott's view.
 * A product hypothesis, written as such: no prerequisite relation between
 * notions exists yet to send the member elsewhere, so a person decides, never the app.
 */
export const CYCLES_A_REVOIR_ELIOTT = 2;

/** Share of the Vimeo duration watched that opens the next step (REGLES §8 ter, Progression). */
export const PART_DEVERROUILLAGE = 0.6;

/** Share of the duration that counts as "seen in full", shown to Eliott only (REGLES §8 ter, Progression). */
export const PART_VUE_ENTIERE = 0.99;

/** Minimal position, in seconds, from which the player offers to resume (REGLES §8 ter, Progression). */
export const REPRISE_MIN_SEC = 5;

/**
 * Days after an acquisition at which the same notion comes back, cold (REGLES §8 quinquies ③,
 * label CADRE). Each gap is longer than the previous one because the retention sought is a matter
 * of weeks: a retest close to the acquisition measures what is still warm, not what stayed.
 */
export const RAPPELS_JOURS = [2, 7, 21] as const;

/**
 * The days that follow RAPPELS_JOURS: a notion he knows still comes back after the 21st day. Past the last one
 * it comes back again and again, at the longest gap of the scale (`calendrier.ts`).
 */
export const RAPPELS_SUITE_JOURS = [45, 90] as const;

/** Hours before the same recall item can be selected again (REGLES §8 quinquies ③). */
export const REFROIDISSEMENT_H = 72;

/**
 * Reviews offered per 24 hours at most. The privacy page promises this number to the member (section 9, « Deux questions
 * au plus par 24 heures »): it never rises before its sentence does (preavis-formation.test.tsx reads the number there).
 */
export const RAPPELS_PAR_JOUR_MAX = 2;

/** Warm/cold pairs before the member sees his own calibration, as raw pairs, never a score (REGLES §8 quinquies ③). */
export const PAIRES_CALIBRATION_MIN = 3;

/** Size of an evaluation series of an "identify" or "classify" objective from which interleaving is required (REGLES §8 quinquies ③). */
export const SERIE_ENTRELACEE_MIN = 4;

/** Categories an interleaved series mixes at least, plus one "no valid setup" item (REGLES §8 quinquies ③). */
export const CATEGORIES_ENTRELACEES_MIN = 2;

/** Variants of one lesson at most, first lesson of a module only (REGLES §8 ter, Adaptation). */
export const VARIANTES_MAX = 2;

/** Milliseconds in one day: the unit the recall schedule adds to a date (never a threshold by itself). */
export const MS_PAR_JOUR = 86_400_000;

/**
 * The reviews follow each member's own answers (`calendrier-fsrs.ts`) while true ; false keeps the scale of
 * RAPPELS_JOURS and RAPPELS_SUITE_JOURS for every member, with nothing to migrate: no date is stored. A point he read
 * and never missed keeps the scale from its card either way (`revisions.ts`, `rappelDuPoint`).
 */
export const CALENDRIER_ADAPTATIF = true;

/** The chance of remembering a notion on the day it comes back that the adaptive calendar aims at. */
export const RETENTION_VISEE = 0.9;

/**
 * The longest gap of the adaptive calendar, in days: a notion he knows well still comes back three times a year at
 * least, inside the bound of 3 to 15 returns a year that revisions-simulation.test.ts holds.
 */
export const INTERVALLE_MAX_JOURS = 120;

/** Answers on one notion closer than this to the first of them are one review for the adaptive calendar. */
export const REGROUPEMENT_MS = MS_PAR_JOUR;

/**
 * The estimated length of a module (vue-parcours.ts `dureeEstimeeSec`). Reading speed in words per
 * minute: HYPOTHESIS, prudent, under the mean of 238 measured in silent reading of non-fiction in English (Brysbaert,
 * Journal of Memory and Language 109, 2019, 190 studies). To replace by the median of the real passages.
 */
export const LECTURE_MOTS_PAR_MINUTE = 200;

/** Seconds per question with choices: HYPOTHESIS, to replace by the median of the real answers. */
export const SEC_PAR_QUESTION_A_CHOIX = 30;

/**
 * Seconds per written answer: HYPOTHESIS, to replace by the median of the real answers. Six minutes, the mean of four for
 * a plain one and eight for one that asks to open a chart first: about half of them do, and nothing in the course marks
 * them. So a module with few of them is told a little long, the last one a little short.
 */
export const SEC_PAR_REPONSE_ECRITE = 360;

/** Questions he meets on one video of the module at most: one at a time, until one is right. HYPOTHESIS, as above. */
export const QUESTIONS_PAR_VIDEO = 2;

/** The estimated length is rounded UP to this step, 5 minutes (never down: the member is never promised less). */
export const ARRONDI_DUREE_SEC = 300;

/*
 * The admin's view before a call (`avant-appel.ts`). Every number below is a HYPOTHESIS, to set again on the first real
 * passages: no study gives any of them. What they count comes from elsewhere and is named here: the window is
 * FENETRE_TENTATIVES (REGLES section 6), an absence is JOURS_ABSENCE_RETOUR (constants.ts), « seen in full » is
 * PART_VUE_ENTIERE (REGLES section 8 ter).
 */

/** Wrong answers given while certain, among the last FENETRE_TENTATIVES counted ones of a notion. HYPOTHESIS. */
export const SUR_ET_FAUX_MIN = 2;

/** Times the same wrong idea is chosen. HYPOTHESIS. */
export const MEME_IDEE_MIN = 2;

/** Different questions of a notion whose last answer is right, by guessing. HYPOTHESIS. */
export const DEVINEES_MIN = 2;

/** Times he says « Oublié » on one notion. HYPOTHESIS. */
export const OUBLIS_MIN = 2;

/** Times he says « Trop vite » on one notion. HYPOTHESIS. */
export const TROP_VITE_MIN = 2;

/** The same answer to one question sent twice closer than this is one answer sent by two tabs. HYPOTHESIS. */
export const DOUBLON_MS = 60_000;

/** Time on screen a card takes at least, per block, to be read and not only scrolled through. HYPOTHESIS. */
export const MS_PAR_BLOC_LU = 2_000;

/** Share of the blocks of a card under which it was only skimmed. HYPOTHESIS. */
export const PART_CARTE_SURVOLEE = 0.5;

/** Share of a video under which, with SAUTS_AVANT_MIN jumps forward, it was only skimmed. HYPOTHESIS. */
export const PART_VIDEO_SURVOLEE = 0.6;

/** How long a slice of a video that holds a pause may have waited on it before it reached the server. HYPOTHESIS. */
export const PAUSE_DANS_UNE_TRANCHE_MS = 300_000;

/** Jumps forward in one video, with a share seen under PART_VIDEO_SURVOLEE. HYPOTHESIS. */
export const SAUTS_AVANT_MIN = 3;

/**
 * Times one passage of a video is watched. HYPOTHESIS ; that a passage watched again goes with a video felt harder is
 * an association, not a cause (Li, Kidzinski, Jermann, Dillenbourg, 2015, abstract read).
 */
export const PASSAGE_REVU_MIN = 3;

/** Seconds a passage lasts at least: whole seconds overlap by one at each pause. HYPOTHESIS. */
export const PASSAGE_MIN_SEC = 5;

/** Seconds after the minute of a question in which a passage watched again is about it. HYPOTHESIS. */
export const PASSAGE_APRES_ANCRE_SEC = 60;

/** Returns up in one card, over VISITES_REMONTEES_MIN visits at least. HYPOTHESIS. */
export const REMONTEES_MIN = 3;

/** Visits of one card in which he returned up. HYPOTHESIS. */
export const VISITES_REMONTEES_MIN = 2;
