/**
 * The order in which a member sees the options of a question. The bank's own order lets the place of
 * the right answer be guessed, and a member who meets a question again remembers the place, not the idea.
 *
 * Only the DRAWING order changes. A screen still sends the rank of the option in the bank, so the action that judges,
 * the trap, the kept text and the correction name the same option as before: nothing downstream knows about the order.
 *
 * Pure, and the same on the server and in the browser: no clock, no chance at render, so nothing moves at hydration nor
 * when the page is reloaded before an answer. The draw changes with the member, the question, and each answer he gave
 * to it. Two draws in a row may be equal: forbidding it would itself give a place away.
 *
 * The order shown can be computed again from the rows kept (CONTRAT-DONNEES.md): any change to this file that moves a
 * draw takes a new `VERSION`, and its date there.
 */
const VERSION = 'm1';

/** What the server hands a screen with a question, to draw its options. */
export type Melange = {
  /** From the member and the question (`graineMelange`, empreinte.ts): never his id itself. */
  readonly graine: string;
  /** How many answers of his to this question were kept before this display. */
  readonly essai: number;
};

/** An option that is only « Oui », « Non », « Vrai » or « Faux ». */
const OUI_NON_SEUL = /^(?:oui|non|vrai|faux)[\s.!]*$/iu;
/** An option that starts with one of these words and goes on (« Oui : ... »). */
const OUI_NON_DEBUT = /^(?:oui|non|vrai|faux)(?!\p{L})/iu;

/** An option that is only « Toutes », « Aucune des deux », « Les deux premières », « Ni l'une ni l'autre »... */
const GROUPE_SEUL =
  /^(?:toutes?|tous|aucune?|les (?:deux|trois|quatre)|ni l['’]une? ni l['’]autre|l['’]une? (?:et|ou) l['’]autre)(?: (?:des|de ces|les|ces))?(?: (?:deux|trois|quatre))?(?: (?:premiers?|premières?|derniers?|dernières?|autres))?[\s.!]*$/iu;
/** An option that points at the list itself: « aucune des autres », « les deux premières », « ci-dessus », « option B ». */
const LISTE = [
  /(?<!\p{L})(?:toutes? les|tous les|aucune? des|aucune? de ces) (?:(?:deux|trois|quatre) )?(?:autres|réponses|options|propositions)(?!\p{L})/iu,
  /(?<!\p{L})(?:les|des|aux) (?:deux|trois|quatre) (?:premiers|premières|derniers|dernières|autres)(?!\p{L})/iu,
  /(?<!\p{L})ci-(?:dessus|dessous)(?!\p{L})/iu,
  /(?<!\p{L})(?:réponse|option|proposition)s? (?:précédente|suivante)s?(?!\p{L})/iu,
  /(?<!\p{L})(?:les (?:deux|trois|quatre)|toutes ces|ces (?:deux|trois|quatre)) (?:réponses|options|propositions)(?!\p{L})/iu,
  /(?<!\p{L})(?:les (?:deux|trois|quatre)|tout cela|tout ça) à la fois(?!\p{L})/iu,
  /(?<!\p{L})(?:première|deuxième|troisième|quatrième|dernière) (?:réponse|option|proposition)(?!\p{L})/iu,
  /(?<!\p{L})(?:réponse|option|proposition)s? du (?:haut|bas|milieu)(?!\p{L})/iu,
  /(?<!\p{L})(?:réponse|option|proposition)s? (?:[A-D]|[1-9])(?![\p{L}\p{N}'’])/u,
];

/** Whether the options may change places: never a yes or no question, never when one of them talks of a place. */
export function melangeable(options: readonly string[]): boolean {
  const textes = options.map((o) => o.trim());
  if (textes.some((t) => OUI_NON_SEUL.test(t))) return false;
  if (textes.length === 2 && textes.every((t) => OUI_NON_DEBUT.test(t))) return false;
  return !textes.some((t) => GROUPE_SEUL.test(t) || LISTE.some((r) => r.test(t)));
}

/** A number drawn from a text: FNV-1a, then the finish of MurmurHash3, so two close texts give two far numbers. */
function tirage(texte: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i += 1) h = Math.imul(h ^ texte.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * The ranks of the options in the bank, in the order to draw them ; the bank's order without a seed, or when the options
 * may not move. The screen maps these ranks: what it sends is the rank, never the place.
 */
export function ordreMontre(
  options: readonly string[],
  melange: Melange | undefined,
): readonly number[] {
  const rangs = options.map((_, i) => i);
  if (!melange || !melangeable(options)) return rangs;
  const cles = rangs.map((i) => tirage(`${VERSION}|${melange.graine}|${melange.essai}|${i}`));
  return rangs.sort((a, b) => cles[a]! - cles[b]! || a - b);
}
