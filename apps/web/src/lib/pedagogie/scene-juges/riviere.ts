import { BORNES_SCENE } from './bornes.ts';
import type { Donnees, Moment } from '../scene';

/** What the actor `riviere` needs, and everything that refuses it by name: a card whose data are false never loads (`JUGES`, scene.ts). */
export const JEUX = [
  /** The lamps light up, one after the other. */
  'allume',
  /** He puts them out. */
  'eteint',
  /** Alone by the water: he throws his line, at random or where something moves. */
  'lance',
  /** A judged choice: each wrong answer leaves the stage (`part`), the right one is what stays. */
  'part',
  /** A judged choice of two lines: the first one holds to a lamp, the second one to nothing. */
  'copie',
  /** Eight cards on the water, three to keep. */
  'trois',
  /** A real market where the lamps stood ; he says what he reads in it. */
  'lit',
  /** The water, his line: he writes. */
  'ecrit',
  /** What he read, and one lamp that comes back. */
  'regard',
] as const;
export type Jeu = (typeof JEUX)[number];
const PARTS = ['poisson', 'riviere', 'pecheur', 'reste'] as const;
type Part = (typeof PARTS)[number];

export interface DonneesRiviere {
  /** « open,high,low,close », one candle after the other. */
  readonly marche: string;
  /** From left to right ; the one in the middle comes back at the end, under another name. */
  readonly lampes: readonly { readonly nom: string; readonly dit: string }[];
  readonly eteint: string;
  /** What the line met: nothing yet, nothing here, the ring. */
  readonly lance: { readonly hasard: string; readonly cote: string; readonly vu: string };
  readonly cartes: readonly {
    readonly nom: string;
    readonly dit: string;
    readonly bonne?: boolean;
  }[];
  readonly trois: string;
  /** What he said of the market, written on the water ; in the order of the answers. */
  readonly lecture: Readonly<Record<'prix' | 'indice' | 'conviction', readonly string[]>>;
  /** Under his answers: the words he meets, where to show it, nothing to show, shown. */
  readonly aide: Readonly<Record<'mots' | 'montre' | 'rien' | 'note', string>>;
  readonly noms: Readonly<Record<(typeof NOMS)[number], string>>;
  /** What a screen reader says of what he touches. */
  readonly gestes: Readonly<Record<(typeof GESTES)[number], string>>;
  readonly etats: Readonly<Record<string, { readonly joue: Jeu; readonly part?: readonly Part[] }>>;
}
const NOMS = ['riviere', 'poisson', 'pecheur', 'premier', 'second', 'marche', 'regard'] as const;
const GESTES = ['eteindre', 'eau', 'rond', 'marche'] as const;
const AIDES = ['mots', 'montre', 'rien', 'note'] as const;
const LECTURE = { prix: 4, indice: 4, conviction: 3 } as const;
/** « Nothing precise »: the last clue, the one that has no place on a chart. */
export const SANS_LIEU = LECTURE.indice - 1;
export const [NB_LAMPES, NB_CARTES, NB_BONNES] = [5, 8, 3];
const BOUGIES_MIN = 20;

interface Bougie {
  readonly o: number;
  readonly h: number;
  readonly l: number;
  readonly c: number;
}
export const bougiesDe = (texte: unknown): Bougie[] =>
  String(texte)
    .trim()
    .split(/\s+/)
    .map((b) => {
      const [o = NaN, h = NaN, l = NaN, c = NaN] = b.split(',').map(Number);
      return { o, h, l, c };
    });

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
 * Everything that refuses its data, by name: the actor does not start on a night it could not tell to its end. With the
 * moments of the card, what the picture does to each answer is compared to the answers themselves: a river that leaves when
 * he says « the fish » would lie without an error.
 */
export function fautesDeRiviere(d: Donnees, moments?: readonly Moment[]): string[] {
  const o: string[] = [];
  const x = (k: string): Record<string, unknown> => (objet(d[k]) ? d[k] : {});
  const liste = (k: string) => (Array.isArray(d[k]) ? (d[k] as unknown[]) : []);
  const B = bougiesDe(d['marche']);
  if (
    B.length < BOUGIES_MIN ||
    !B.every(
      (b) =>
        Number.isFinite(b.o + b.h + b.l + b.c) &&
        b.h >= Math.max(b.o, b.c) &&
        b.l <= Math.min(b.o, b.c),
    )
  )
    o.push(`marche : ${BOUGIES_MIN} bougies « ouverture,haut,bas,cloture » au moins, le haut et le bas tiennent le corps`); // prettier-ignore
  const dites = (k: string, n: number) =>
    liste(k).length === n && liste(k).every((e) => objet(e) && nom(e['nom']) && phrase(e['dit']));
  if (!dites('lampes', NB_LAMPES)) o.push(`lampes : ${NB_LAMPES}, un nom et un texte chacune`);
  if (!dites('cartes', NB_CARTES)) o.push(`cartes : ${NB_CARTES}, un nom et un texte chacune`);
  else if (liste('cartes').filter((e) => objet(e) && e['bonne'] === true).length !== NB_BONNES)
    o.push(`cartes : ${NB_BONNES} bonnes, ni plus ni moins`);
  for (const k of ['eteint', 'trois']) if (!phrase(d[k])) o.push(`${k} : un texte`);
  for (const k of ['hasard', 'cote', 'vu']) if (!phrase(x('lance')[k])) o.push(`lance ${k} : un texte`); // prettier-ignore
  for (const k of AIDES) if (!phrase(x('aide')[k])) o.push(`aide ${k} : un texte`);
  for (const [k, n] of Object.entries(LECTURE)) {
    const v = x('lecture')[k];
    if (!(Array.isArray(v) && v.length === n && v.every((m) => nom(m, 40)))) o.push(`lecture ${k} : ${n} mots`); // prettier-ignore
  }
  for (const k of NOMS) if (!nom(x('noms')[k], k === 'marche' ? 40 : undefined)) o.push(`nom ${k}`);
  for (const k of GESTES) if (!nom(x('gestes')[k], 40)) o.push(`geste ${k} : son nom`);

  const etats = Object.entries(x('etats'));
  const joues = etats.map(([, e]) => (objet(e) ? e['joue'] : undefined));
  const rangs = joues.map((j) => JEUX.findIndex((k) => k === j));
  if (rangs.length === 0 || rangs.includes(-1)) o.push(`etats : joue ${JEUX.join(', ')}`);
  else if (rangs.some((r, i) => i > 0 && r <= rangs[i - 1]!))
    o.push('etats : chaque jeu une fois, dans leur ordre');
  for (const [k, e] of etats) {
    if (!objet(e)) continue;
    const part = e['part'];
    if (e['joue'] === 'part' && !(Array.isArray(part) && part.every((p) => PARTS.some((q) => q === p)) && part.filter((p) => p === 'reste').length === 1)) {
      o.push(`etat ${k} : part, ce qui s en va a chaque reponse, « reste » une fois`);
      continue;
    } // prettier-ignore
    const g = moments?.find((m) => m.id === k)?.geste;
    if (!moments) continue;
    const options = g?.type === 'choix' && !g.libre ? g.options : [];
    if (e['joue'] === 'part' && !(options.length === (part as Part[]).length && options.every((q, i) => q.juste === ((part as Part[])[i] === 'reste'))))
      o.push(`etat ${k} : une part par reponse, « reste » pour la juste`); // prettier-ignore
    if (e['joue'] === 'copie' && !(options.length === 2 && options[1]!.juste))
      o.push(`etat ${k} : deux reponses, la seconde est juste`);
    if (e['joue'] === 'lit' && !(g?.type === 'fiche' && Object.values(LECTURE).every((n, i) => g.champs[i]?.options.length === n) && g.champs.length === 3))
      o.push(`etat ${k} : le prix, l indice, la conviction, autant de reponses que la lecture`); // prettier-ignore
    if (['eteint', 'lance', 'trois'].includes(String(e['joue'])) && g?.type !== 'scene')
      o.push(`etat ${k} : un geste sur la scene`);
  }
  return o;
}
