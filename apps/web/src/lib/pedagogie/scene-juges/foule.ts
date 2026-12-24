import { BORNES_SCENE } from './bornes.ts';
import type { Donnees, Moment } from '../scene';

/** What the actor `foule` needs, and everything that refuses it by name: a card whose data are false never loads (`JUGES`, scene.ts). */
export const JEUX = [
  /** The crowd goes by, then fades: the fine line alone, as it was sold to him. */
  'passe',
  /** A placement: he touches it once, the line lives without him. */
  'place',
  /** The line becomes one button ; pressed, it throws confetti. */
  'achete',
  /** The confetti stretch into the crowd: he holds his line, and may not let go. */
  'tient',
  /** The situations to sort, a line each: one point at the start, or points all along. */
  'trie',
  /** Two of them stay, one of each kind, while he writes. */
  'ecrit',
  /** A day goes over the crowd ; his evening comes last. */
  'soir',
  /** One point a day, put down by his hand. */
  'heures',
] as const;
export type Jeu = (typeof JEUX)[number];

const NOMS = ['toi', 'decision', 'point', 'pleins', 'soir', 'placement', 'trading'] as const;
const GESTES = ['toucher', 'acheter', 'tenir', 'poser'] as const;
const PHRASES = [
  /** The placement: touched once ; touched again. */
  'fait', 'rien',
  /** The button. */
  'fete',
  /** Held: the crowd comes ; all of it is there ; held again after that. Let go: too soon ; to press the button. */
  'tient', 'petit', 'encore', 'lache', 'parti',
  /** Before the first thing to sort. */
  'tri',
] as const; // prettier-ignore
export interface DonneesFoule {
  /** The four in front of him, in the order they come: a name, and who they are. */
  readonly eux: readonly { readonly nom: string; readonly qui: string }[];
  readonly noms: Readonly<Record<(typeof NOMS)[number], string>>;
  /** What a screen reader says of what he touches ; `acheter` is written on its button. */
  readonly gestes: Readonly<Record<(typeof GESTES)[number], string>>;
  /** When he decides, along each situation to sort (0 to 1): once at the start, or on the way too. */
  readonly points: readonly (readonly number[])[];
  readonly dit: Readonly<Record<(typeof PHRASES)[number], string>>;
  /** The button, once he has let go to press it. */
  readonly vu: string;
  /** Said of each day he puts down. */
  readonly jours: readonly string[];
  readonly etats: Readonly<Record<string, { readonly joue: Jeu }>>;
}
export const [NB_EUX, SEMAINE, JOURS] = [4, 7, 24];
/** A placement is decided at its start, never on the way. */
const DEBUT = 0.1;

const objet = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const nom = (v: unknown, max: number = BORNES_SCENE.etiquetteSignes): v is string =>
  typeof v === 'string' && v.trim() !== '' && v.length <= max && !/<[a-z/!]/i.test(v);
const phrase = (v: unknown): v is string =>
  typeof v === 'string' &&
  v.trim() !== '' &&
  !/<[a-z/!]/i.test(v) &&
  v
    .split(/(?<=[.!?…])\s+/)
    .every((p) => p.split(/\s+/).filter((m) => /[\p{L}\p{N}]/u.test(m)).length <= BORNES_SCENE.phraseMots); // prettier-ignore

/**
 * Everything that refuses its data, by name: the actor does not start on a crowd it could not show to the end. With the
 * moments of the card, the points of each situation are compared to its right case: a placement drawn with points all along
 * would teach the opposite without an error.
 */
export function fautesDeFoule(d: Donnees, moments?: readonly Moment[]): string[] {
  const o: string[] = [];
  const x = (k: string): Record<string, unknown> => (objet(d[k]) ? d[k] : {});
  const liste = (k: string) => (Array.isArray(d[k]) ? (d[k] as unknown[]) : []);
  if (liste('eux').length !== NB_EUX || !liste('eux').every((e) => objet(e) && nom(e['nom']) && nom(e['qui'])))
    o.push(`eux : ${NB_EUX}, un nom et qui ils sont`); // prettier-ignore
  for (const k of NOMS) if (!nom(x('noms')[k])) o.push(`nom ${k}`);
  for (const k of GESTES) if (!nom(x('gestes')[k], BORNES_SCENE.caseSignes)) o.push(`geste ${k} : son nom`); // prettier-ignore
  for (const k of PHRASES) if (!phrase(x('dit')[k])) o.push(`dit ${k} : un texte`);
  if (!nom(d['vu'], BORNES_SCENE.boutonSignes)) o.push('vu : le bouton');
  if (liste('jours').length !== SEMAINE || !liste('jours').every(phrase))
    o.push(`jours : ${SEMAINE} textes`);
  const points = liste('points');
  const bons = (p: unknown): p is number[] =>
    Array.isArray(p) &&
    p.every((u, i) => typeof u === 'number' && u >= 0 && u <= 1 && (i === 0 || u > p[i - 1])) &&
    p[0] <= DEBUT;
  if (!points.every(bons)) o.push('points : de 0 a 1, dans l ordre, le premier au debut');
  else if (!points.some((p) => p.length === 1) || !points.some((p) => p.length > 1))
    o.push('points : un placement et un trade au moins');

  const etats = Object.entries(x('etats'));
  const rangs = etats.map(([, e]) => JEUX.findIndex((j) => objet(e) && e['joue'] === j));
  if (rangs.length === 0 || rangs.includes(-1)) o.push(`etats : joue ${JEUX.join(', ')}`);
  else if (rangs.some((r, i) => i > 0 && r <= rangs[i - 1]!))
    o.push('etats : chaque jeu une fois, dans leur ordre');
  for (const [k, e] of moments ? etats : []) {
    const g = moments?.find((m) => m.id === k)?.geste;
    const joue = objet(e) ? e['joue'] : undefined;
    if (joue === 'trie') {
      const items = g?.type === 'ranger' && g.cases.length === 2 ? g.items : [];
      if (items.length !== points.length || !items.every((i, n) => (i.bonne === 0) === ((points[n] as unknown[]).length === 1)))
        o.push(`etat ${k} : une ligne par chose a ranger, un seul point pour la premiere case`); // prettier-ignore
    } else if (['place', 'achete', 'tient', 'heures'].includes(String(joue)) && g?.type !== 'scene')
      o.push(`etat ${k} : un geste sur la scene`);
  }
  return o;
}

/**
 * The four, each with its own way of moving: how many, the length of a mark (share of the stage), its layers of light (width,
 * strength), its glow, its speed, and the band it keeps, from -1 (the top) to 1 (the foot).
 */
