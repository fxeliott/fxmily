/**
 * Closed glossary of the pedagogy module (suite v3, phase 03, U6).
 *
 * contrat : REGLES §8 (one name per concept, extension by traced addition, never by reuse ; words
 * already taken in the app), §13 and D21 (the "Ichor" entry
 * exists, nothing is plugged in). The admitted anglicisms and the unified notation stay in REGLES §8
 * until a phase that lints course text needs them in code.
 *
 * This file names things ; what each thing is, in the app's voice, lives in `copy.ts` under
 * `glossaire.<nom>` (one place for all interface copy). Every list is a closed tuple: a word missing
 * here does not exist for a pedagogical object.
 */

/** The pedagogical objects, one name each, in the order of REGLES §8. */
export const OBJETS = [
  'module',
  'etape',
  'carte',
  'bloc',
  'notion',
  'enonce',
  'test-de-notion',
  'question-libre',
  'auto-evaluation',
  'exercice-de-replay',
  'compte-rendu',
  'correction',
  'satellite',
  'palier',
  'routine',
  'passage',
] as const;
export type Objet = (typeof OBJETS)[number];

/** Tools named in the course, never plugged in (D21). Their definition is `glossaire.<id>` in copy.ts. */
export const OUTILS_NOMMES = ['ichor'] as const;

/**
 * Words already taken in the app, forbidden as the name of a pedagogical object (REGLES §8).
 * The interface word of the notion test is "Vérifie ce que tu sais faire", never "QCM".
 */
export const MOTS_PRIS = [
  { mot: 'carte mentale', raison: 'MentalMapCard existe' },
  { mot: 'Entraînement', raison: 'le mode /training porte ce mot seul' },
  { mot: 'Séances', raison: 'la section des séances existe' },
  { mot: 'QCM', raison: "jamais comme mot d'interface" },
  { mot: 'entraînement terminé', raison: "l'entraînement ne se termine jamais (D16)" },
] as const;
