/**
 * In three rounds each fix closed one pair of filled buttons and a new
 * pair appeared, because each component decided alone whether it was filled. This is the one place that decides: it
 * receives what the module screen shows and returns the identity of its ONE filled button, or null. Every candidate
 * reads it through the module's player (`useEstPlein`, `usePleinAilleurs` in affiche-video.tsx) ; a button it does not
 * name is discreet.
 */

/** The screens of the action panel that, their write done, wait for their « Continuer », in the order of the code. */
export const ECRANS_QUI_ATTENDENT = ['porte', 'auto-evaluation', 'question-libre'] as const;
export type EcranQuiAttend = (typeof ECRANS_QUI_ATTENDENT)[number];

/** Where the gesture of the open step lives: its send button in the panel, or the link « Continuer » to its page. */
export type GesteDeLEtape = 'auto-evaluation' | 'question-libre' | 'lien';

/** What the module screen shows, as the player knows it (the server's props, then each gesture). */
export type EcranDuModule = {
  /** (0) The screens that show their « Continuer »: the gate validated, the self-assessment or the free question stored. */
  readonly attendent: readonly EcranQuiAttend[];
  /** (a) The gate open: its form, after a wrong answer or a lost send too. */
  readonly porteOuverte: boolean;
  /** (b) His return on his sentence is due. */
  readonly seance: boolean;
  /** (b) The question before the video is posed, neither answered nor set aside (stale included: « Recharger »). */
  readonly questionAvant: boolean;
  /** (b) The questions before the video are still to answer, none set aside: they come before it, never in its way. */
  readonly avantTest: boolean;
  /** (c) « Regarder » offers a video not seen yet, or the next part. */
  readonly aRegarder: boolean;
  /** (d) The video went to its end and the gate offers its declaration. */
  readonly declaration: boolean;
  /** (e) The open step whose screen is served, and where its gesture lives ; null otherwise. */
  readonly etape: GesteDeLEtape | null;
};

export type BoutonPlein =
  | `continuer:${EcranQuiAttend}`
  | 'valider'
  | 'seance'
  | 'question-avant'
  | 'avant-test'
  | 'regarder'
  | 'declaration'
  | `etape:${GesteDeLEtape}`;

/** The one filled button, strongest first: (0) a « Continuer » waiting, then (a), (b), (c), (d) and (e). */
export function boutonPlein(e: EcranDuModule): BoutonPlein | null {
  const attend = ECRANS_QUI_ATTENDENT.find((x) => e.attendent.includes(x));
  if (attend) return `continuer:${attend}`;
  if (e.porteOuverte) return 'valider';
  if (e.seance) return 'seance';
  if (e.questionAvant) return 'question-avant';
  if (e.avantTest) return 'avant-test';
  if (e.aRegarder) return 'regarder';
  if (e.declaration) return 'declaration';
  return e.etape ? `etape:${e.etape}` : null;
}
