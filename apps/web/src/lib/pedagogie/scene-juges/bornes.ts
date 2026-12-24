/** How long a line of a scene may be: read by the reader of the moments (scene.ts) and by the judge of each actor. */
export const BORNES_SCENE = {
  momentsMin: 2,
  momentsMax: 12,
  titreMots: 12,
  phraseMots: 25,
  optionsMin: 2,
  optionsMax: 4,
  pasMin: 2,
  pasMax: 10,
  champsMax: 5,
  /** `@enchaine 400`: the longest wait an author may ask for, in milliseconds. */
  delaiMax: 7000,
  /** An answer, a case, a label on the stage, the button: in signs. */
  optionSignes: 80,
  caseSignes: 40,
  etiquetteSignes: 24,
  boutonSignes: 28,
} as const;
