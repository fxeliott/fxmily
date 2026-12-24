import { BORNES_SCENE } from './bornes.ts';
import type { Donnees } from '../scene';

/** What the actor `corde` needs, and everything that refuses it by name: a card whose data are false never loads (`JUGES`, scene.ts). */
export const JEUX = [
  /** The thread draws itself, then breathes. */
  'vient',
  /** He pulls it up. */
  'objectif',
  /** Five empty days: wait, or invent a trade. */
  'semaine',
  /** The same week: he lets the target go. */
  'lacher',
  /** A judged choice of two: the first one snaps, the second one becomes a cord. */
  'patrons',
  /** Five strings, one to touch. */
  'cordes',
  /** His own alone, while he writes. */
  'ecrit',
  /** The year ahead: only its first step is lit. */
  'demain',
] as const;
export type Jeu = (typeof JEUX)[number];
export interface DonneesCorde {
  /** The name of the handle, and of the two gestures of a day. */
  readonly objectif: string;
  readonly prendre: string;
  readonly attendre: string;
  /** Names laid on the stage: the days, two places of five years, two of a year, the invented trades, the strings. */
  readonly jours: readonly string[];
  readonly durees: readonly string[];
  readonly mois: readonly string[];
  readonly inventes: readonly string[];
  readonly cordes: readonly string[];
  /** What is said up to a height of the target, from « not yet » to « large » ; the second one is the small target. */
  readonly paliers: readonly { readonly a: number; readonly dit: string }[];
  /** Said of each day that waits, of each invented trade, of a small target that breaks all the same. */
  readonly attente: readonly string[];
  readonly pris: readonly string[];
  readonly petit: string;
  /** The week held to its end: with invented trades, then without any. */
  readonly tenu: readonly string[];
  readonly libre: string;
  /** The question of each string. */
  readonly questions: readonly string[];
  readonly etats: Readonly<Record<string, { readonly joue: Jeu }>>;
}
const NOMS = { jours: 5, durees: 2, mois: 2, inventes: 3, cordes: 5 } as const;
const PHRASES = { attente: 5, pris: 3, tenu: 2, questions: 5 } as const;
const PALIERS = 4;

const objet = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const nom = (v: unknown): v is string =>
  typeof v === 'string' && v.trim() !== '' && v.length <= BORNES_SCENE.etiquetteSignes;
const phrase = (v: unknown): v is string =>
  typeof v === 'string' &&
  v.trim() !== '' &&
  !/<[a-z/!]/i.test(v) &&
  v
    .split(/(?<=[.!?…])\s+/)
    .every((p) => p.split(/\s+/).filter((m) => /[\p{L}\p{N}]/u.test(m)).length <= BORNES_SCENE.phraseMots); // prettier-ignore

/** Everything that refuses its data, by name: the actor does not start on a week it could not tell to its end. */
export function fautesDeCorde(d: Donnees): string[] {
  const fautes: string[] = [];
  const liste = (k: string, n: number, bon: (v: unknown) => boolean, quoi: string) => {
    const v = d[k];
    if (!Array.isArray(v) || v.length !== n || !v.every(bon)) fautes.push(`${k} : ${n} ${quoi}`);
  };
  for (const [k, n] of Object.entries(NOMS))
    liste(k, n, nom, `noms, ${BORNES_SCENE.etiquetteSignes} signes au plus`);
  for (const [k, n] of Object.entries(PHRASES))
    liste(k, n, phrase, `textes, ${BORNES_SCENE.phraseMots} mots par phrase au plus`);
  for (const k of ['objectif', 'prendre', 'attendre']) if (!nom(d[k])) fautes.push(`${k} : un nom`);
  for (const k of ['petit', 'libre']) if (!phrase(d[k])) fautes.push(`${k} : un texte`);
  const p = Array.isArray(d['paliers']) ? (d['paliers'] as unknown[]) : [];
  const hauteurs = p.map((x) => (objet(x) && phrase(x['dit']) ? Number(x['a']) : NaN));
  if (
    p.length !== PALIERS ||
    !hauteurs.every((a, i) => a > (hauteurs[i - 1] ?? 0)) ||
    hauteurs.at(-1) !== 100
  )
    fautes.push(`paliers : ${PALIERS} qui montent jusqu a 100, un texte chacun`);
  const joues = objet(d['etats'])
    ? Object.values(d['etats']).map((e) => (objet(e) ? e['joue'] : undefined))
    : [];
  if (joues.length === 0) fautes.push('etats : ce que joue chaque moment');
  const rangs = joues.map((j) => JEUX.findIndex((x) => x === j));
  if (rangs.includes(-1)) fautes.push(`etats : joue ${JEUX.join(', ')}`);
  // Each part starts from what the one before it has left on the stage.
  else if (rangs.some((r, i) => i > 0 && r <= rangs[i - 1]!))
    fautes.push('etats : chaque jeu une fois, dans leur ordre');
  return fautes;
}
