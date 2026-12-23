import { TRADING_PAIRS } from '@/lib/trading/pairs';

/**
 * « J'ai dit non »: the two closed lists of a noted refusal and the words of its block, shared by the screen, the
 * action and the setting. No free text anywhere: a refusal is a pair and a gate.
 */

/** The nine gates of the card « Dire non », in its order: the key that is kept, then the word he reads. */
export const PORTES = {
  biais: 'Biais',
  extreme: 'Extrême',
  origine: 'Origine',
  structure: 'Structure',
  'deja-fait': 'Déjà fait',
  'meme-pari': 'Même pari',
  'meme-moteur': 'Même moteur',
  marge: 'Marge',
  brouillard: 'Brouillard',
} as const;
export type Porte = keyof typeof PORTES;

/**
 * The pairs of the journal, then the crosses of the same eight currencies: more than half of the situations of the
 * exercise « Dire non » are on a cross. The list shows his own first (refus-gestes.tsx).
 */
export const PAIRES = [
  ...TRADING_PAIRS,
  'EURGBP',
  'EURJPY',
  'EURCHF',
  'EURAUD',
  'EURCAD',
  'EURNZD',
  'GBPJPY',
  'GBPCHF',
  'GBPAUD',
  'GBPCAD',
  'GBPNZD',
  'AUDJPY',
  'AUDCHF',
  'AUDCAD',
  'AUDNZD',
  'NZDJPY',
  'NZDCHF',
  'NZDCAD',
  'CADJPY',
  'CADCHF',
  'CHFJPY',
] as const;
export type Paire = (typeof PAIRES)[number];

export type Refus = { readonly paire: Paire; readonly porte: Porte };

/** Proposed wording, none of it approved by the owner yet: shown nowhere while the setting is off. */
export const A_APPROUVER = {
  titre: "J'ai dit non",
  aide: 'Tu laisses passer un trade ? Touche la porte qui était fermée.',
  paire: 'La paire',
  'paire.choisir': 'Choisis',
  'paire.d-abord': "Choisis d'abord la paire.",
  note: 'Noté : {paire}, {porte}.',
  deja: "Déjà noté aujourd'hui : {paire}, {porte}.",
  annuler: 'Annuler',
  annule: 'Annulé.',
  /** « fois » never changes: one sentence for one and for many. */
  sept: 'Ces sept derniers jours, tu as dit non {n} fois.',
  /** The privacy text, section 9 (`PRIVACY_SECTION_9`), one line more in « Ce que l'app garde »: the setting waits for it. */
  'confidentialite.garde':
    'les trades que tu laisses passer, quand tu les notes avec « J’ai dit non » : la paire, la porte fermée et le jour (pour ces gestes-là, jamais l’heure) ; ils servent à te montrer combien de fois tu as dit non ces sept derniers jours ;',
} as const;
