/**
 * The one motion language of the formation, for code that animates by script (Web Animations, a frame loop). The
 * same values as the tokens of formation.css, block [data-formation]: mouvement.test.ts reads the sheet and compares
 * every number here to its token. Durations in milliseconds.
 */
export const MOUVEMENT = {
  /** The answer to a press: a button, a chosen option. */
  appui: 80,
  /** What leaves ; a small fade ; every fade under reduced motion. */
  sortie: 150,
  /** A small move, a disclosure that opens, a message that appears. */
  petit: 240,
  /** A content that arrives ; card to card. The ceiling of a movement of the interface. */
  contenu: 400,
  /** An object that travels from one screen to the next (the plate). */
  voyage: 625,
  /** A step of a scene, a strong moment: reserved. */
  scene: 800,
  /** The gap between things that arrive together. */
  echelon: 40,
  /** The stagger stops there. */
  echelonPlafond: 240,
} as const;

/** The curves as the sheet writes them ; the content spring stays a CSS token, `var(--fx-ressort-contenu)`. */
export const COURBES = {
  /** Opacity, colour, glow: answers at once and settles. */
  reponse: 'cubic-bezier(0.33, 1, 0.68, 1)',
  /** What leaves: speeds up and is gone, with `sortie`. */
  quitte: 'cubic-bezier(0.3, 0, 1, 1)',
  /** Reserved for the strong moments, three screens at most. */
  expressif: 'cubic-bezier(0.16, 1, 0.3, 1)',
} as const;

/** The delay of the thing of rank `rang` among things arriving together: one gap per rank, never past the ceiling. */
export function echelonDe(rang: number): number {
  if (!Number.isFinite(rang) || rang <= 0) return 0;
  return Math.min(Math.floor(rang) * MOUVEMENT.echelon, MOUVEMENT.echelonPlafond);
}
