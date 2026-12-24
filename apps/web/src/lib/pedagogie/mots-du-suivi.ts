import type { CleCopy } from './copy';

/**
 * The line of his reviews, shown on both screens beside the tracking (`LigneDeChoix`): on, with its confirmation, then
 * stopped. One state shows at a time ; a version covers every word its screen can show, so both states are under it.
 */
const MOTS_DES_REVISIONS = [
  'choix.revisions.actives',
  'choix.revisions.arreter',
  'choix.revisions.confirmer',
  'choix.revisions.oui',
  'choix.revisions.non',
  'choix.revisions.arretees',
  'choix.revisions.reprendre',
] as const satisfies readonly CleCopy[];

/**
 * The words he read when he chose the follow-up. The proof of a consent is the text that was
 * shown (GDPR, article 7(1)), so the event of his choice (`preference_modifiee`, field `refusSuivi`) carries the
 * version of the words of the screen he chose on, set by the server (`refuserAdaptationAction`), never received from
 * the browser (its payload is strict). Two screens, two versions: « Avant de commencer » (his first choice) and
 * « Tes choix ». A version names one exact text: when a word under its keys changes in `copy.ts`, its version takes
 * the next number, and its test, which pins the fingerprint of the words of each version, turns red until it does.
 * A version once written is never reused, and the contract keeps each one with its words. A version covers EVERY word
 * its screen shows at the moment of the choice, in the order of the screen (who reads, the titles, the line of his
 * reviews, the link), not only the words of the tracking: the screen tests walk the rendered words against this list.
 * « Avant de commencer » shows its words in two views, his reviews in the first so that all is read before the buttons: each
 * view follows its list, and nothing else is written there, not even on the image ; the list keeps the order it was pinned in.
 * « Tes choix » covers its block (the rest of the Formation page is not the choice) ; neither covers the privacy page
 * its link opens, which has its own text (CONTRAT-DONNEES.md). The first lists left words of
 * the screen out ; no line was written in production, so the versions kept their number `.1` (contract).
 */
export const MOTS_DU_SUIVI = {
  'avant-de-commencer': {
    version: 'avant-de-commencer.2',
    cles: [
      'avant-de-commencer.surtitre',
      'avant-de-commencer.titre',
      'qui-lit.phrase',
      'avant-de-commencer.suivi.titre',
      'avant-de-commencer.suivi.texte',
      'avant-de-commencer.accepter',
      'avant-de-commencer.refuser',
      'avant-de-commencer.revisions.titre',
      ...MOTS_DES_REVISIONS,
      'avant-de-commencer.changer',
      'ouverture.avant.garde-lien',
    ],
  },
  'tes-choix': {
    version: 'tes-choix.1',
    cles: [
      'choix.titre',
      ...MOTS_DES_REVISIONS,
      'choix.suivi.actif',
      'choix.suivi.refuser',
      'choix.suivi.confirmer',
      'choix.suivi.oui',
      'choix.suivi.non',
      'choix.suivi.jamais',
      'choix.suivi.refuse',
      'choix.suivi.accepter',
    ],
  },
} as const satisfies Record<
  string,
  { readonly version: string; readonly cles: readonly CleCopy[] }
>;

export type EcranDuSuivi = keyof typeof MOTS_DU_SUIVI;

/**
 * The form of the traces (`schema_version`) each version of the words announces. A consent covers only what its words
 * said: form 2 (why a card ended and his last gesture, his longest pause, the test or a review opened then left) is
 * written only for a member whose accepted version says 2 (`noter-trace.ts`). « Avant de commencer » says it since its
 * second version, and section 9 of the privacy page with it (its test holds the two together) ; « Tes choix » does not,
 * so a member who accepts there stays in form 1. The type asks a line of every version in service, so new words cannot
 * go out without this choice ; a version once written keeps its line.
 */
const FORMES_ANNONCEES: Readonly<
  Record<(typeof MOTS_DU_SUIVI)[EcranDuSuivi]['version'], 1 | 2> & Record<string, 1 | 2>
> = {
  'avant-de-commencer.1': 1,
  'avant-de-commencer.2': 2,
  'tes-choix.1': 1,
};

/** The form the words of this version announce ; a version nobody knows announces the first one. */
export function formeAnnoncee(version: string): 1 | 2 {
  return Object.hasOwn(FORMES_ANNONCEES, version) ? (FORMES_ANNONCEES[version] ?? 1) : 1;
}

/** The version of the words of the screen of a choice: « Avant de commencer » for his first choice, « Tes choix » after. */
export function versionDesMots(premierChoix: boolean): string {
  return MOTS_DU_SUIVI[premierChoix ? 'avant-de-commencer' : 'tes-choix'].version;
}
