import { generateur, RISQUE_MAX, RISQUE_MIN, simuler, SYSTEME_IMAGINAIRE } from '../simulateur.ts';
import type { Donnees, Moment } from '../scene';

/** What the actor `avenirs` needs, and everything that refuses it by name: a card whose data are false never loads (`JUGES`, scene.ts). */
export const JEUX = ['terrain', 'passe', 'avenirs', 'doubler', 'cases', 'gagnant', 'perdant', 'ecrit', 'retours'] as const; // prettier-ignore
export type Jeu = (typeof JEUX)[number];
/** What the hand does on the stage in these ones. */
const A_LA_MAIN: readonly Jeu[] = ['avenirs', 'doubler', 'cases'];
const NOMS = ['enbut', 'yard', 'interceptee', 'attrapee', 'entree', 'objectif', 'stop', 'haut', 'vide', 'duree', 'risque'] as const; // prettier-ignore
type Nom = (typeof NOMS)[number];
const GESTES = ['jouer', 'lumiere', 'attend'] as const;
const DOUBLER = ['parTrade', 'vides', 'aucun', 'un', 'plusieurs', 'bouton', 'regarde', 'regle', 'encore', 'plancher'] as const; // prettier-ignore
const SIEN = ['debut', 'creuse', 'pleine', 'derniere', 'venues', 'case', 'tenu', 'autre', 'change'] as const; // prettier-ignore
/** The column of a decision ; the row of a result. */
export type Colonne = 0 | 1;
export const [BONNE, MAUVAISE] = [0, 1] as const;
export const [GAGNE, PERDU] = [0, 1] as const;
type Deux<T> = readonly [T, T];

interface Plan {
  readonly entree: number;
  readonly stop: number;
  readonly objectif: number;
}
interface Trade {
  readonly gagne: boolean;
  readonly bonne: boolean;
  /** Written before: its light is full ; hollow without it. */
  readonly plan: boolean;
  readonly oui: string;
  readonly non: string;
}
export interface DonneesAvenirs {
  readonly plan: Plan;
  /** The seed of the first account ; each one after it takes the next. */
  readonly tirage: number;
  readonly noms: Readonly<Record<Nom, string>>;
  readonly gestes: Readonly<Record<(typeof GESTES)[number], string>>;
  readonly avenirs: Readonly<Record<'stop' | 'objectif' | 'vingt', string>>;
  readonly doubler: Readonly<Record<(typeof DOUBLER)[number], string>> & {
    /** For none, for one, for several. */
    readonly baisses: readonly [string, string, string];
  };
  readonly decisions: Deux<string>;
  readonly resultats: Deux<string>;
  /** By row, then by column. */
  readonly cases: Deux<Deux<string>>;
  readonly ligne: string;
  /** One for each step of the moment that plays `cases`, in their order. */
  readonly cas: readonly [Trade, Trade, Trade];
  readonly sien: Readonly<Record<(typeof SIEN)[number], string>> & {
    readonly sansPlan: Deux<string>;
    readonly coherent: Deux<Deux<string>>;
  };
  /** Today, then the three times it comes back. */
  readonly retours: readonly [string, string, string, string];
  readonly etats: Readonly<Record<string, { readonly joue: Jeu }>>;
}

const objet = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
export const nombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const liste = (v: unknown, n: number, bon: (x: unknown) => boolean): v is unknown[] =>
  Array.isArray(v) && v.length === n && v.every(bon);
const mot = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim() !== '' && v.length <= max && !/<[a-z/!]/i.test(v);
/** Said under the gesture: 25 words a sentence at most, like those of a moment. */
const phrase = (v: unknown): v is string =>
  mot(v, 200) && v.split(/(?<=[.!?])\s+/).every((p) => p.split(/\s+/).length <= 25);

// ---------------------------------------------------------------------------------------------
// The two exercises the app already has, on this stage.

export const NB_AVENIRS = 20;
const GRAINE_AVENIRS = 1000;
/** The neutral walk of the exercise « Un passé, vingt avenirs » (lib/pedagogie/vingt-avenirs.ts, server side only): a test
    compares the two, price by price. */
export const [AMPLITUDE, BORNE] = [0.0035, 400];
export function avenirsDe({ entree, stop, objectif }: Plan): readonly (readonly number[])[] {
  return Array.from({ length: NB_AVENIRS }, (_, n) => {
    const h = generateur(GRAINE_AVENIRS + n);
    const prix = [entree];
    for (let i = 0, p = entree; i < BORNE; i++) {
      p = Math.round((p + (h() - 0.5) * AMPLITUDE) * 1e4) / 1e4;
      prix.push(Math.max(stop, Math.min(objectif, p)));
      if (p <= stop || p >= objectif) break;
    }
    return prix;
  });
}
/** The order they are played in: one that ends on the stop, one on the objective, then the others ; null if one is missing. */
export function ordreDe(futurs: readonly (readonly number[])[], p: Plan): readonly number[] | null {
  const [bas, haut] = [p.stop, p.objectif].map((x) => futurs.findIndex((f) => f.at(-1) === x));
  if (bas === undefined || haut === undefined || bas < 0 || haut < 0) return null;
  return [bas, haut, ...futurs.keys()].filter((v, i, t) => t.indexOf(v) === i);
}

const NB_COMPTES = 100;
export const NB_TRADES = SYSTEME_IMAGINAIRE.nombreTrades;
export interface Compte {
  /** How far under its own highest, from 0 to 1, after each trade. */
  readonly y: readonly number[];
  /** The trade that emptied it, or never ; and where its last run of losses began. */
  readonly mort: number;
  readonly chute: number;
  readonly pire: number;
  readonly fin: number;
}
export function comptesDe(tirage: number, risquePct: number, double: boolean): readonly Compte[] {
  const dimensionnement = double ? 'double-apres-perte' : 'fixe';
  return Array.from({ length: NB_COMPTES }, (_, i) => {
    const t = simuler({ ...SYSTEME_IMAGINAIRE, risquePct, dimensionnement, graine: tirage + i });
    let haut = 0;
    const y = t.capital.map((c) => {
      haut = Math.max(haut, c);
      return (haut - c) / haut;
    });
    const n = t.issues.length;
    if (t.ruine) y[n] = 1;
    return {
      y,
      mort: t.ruine ? n : Infinity,
      chute: t.issues.lastIndexOf(true) + 1,
      pire: t.creuxMaxPct / 100,
      fin: t.capital[n] ?? 0,
    };
  });
}
export const videsA = (foule: readonly Compte[], jusqua: number) =>
  foule.filter((c) => c.mort <= jusqua).length;
/** The one that doubled, still wins at the end, and came closest to the floor. */
export const survivantDe = (foule: readonly Compte[]): Compte | undefined =>
  foule
    .filter((c) => c.mort === Infinity && c.fin > 100 && (c.y.at(-1) ?? 1) < 0.2)
    .sort((a, b) => b.pire - a.pire)[0];

/** His handle goes down by steps that a thumb can hold: from 0.1 to 25 % of the account, each time a little more. */
export function risqueA(t: number): number {
  const r = RISQUE_MIN * (RISQUE_MAX / RISQUE_MIN) ** (t / 100);
  if (r < 2) return Math.round(r * 10) / 10;
  return r < 10 ? Math.round(r * 2) / 2 : Math.round(r);
}
export const pourCent = (r: number) => `${String(r).replace('.', ',')} %`;

/**
 * What refuses the data of a card, by its name. With its moments, the gestures too: the image and the words cannot tell two
 * stories (the first trade put away is the account that doubled and won ; his three answers are those the actor reads).
 */
export function fautesDAvenirs(d: Donnees, moments?: readonly Moment[]): string[] {
  const o: string[] = [];
  const x = (k: string): Record<string, unknown> => (objet(d[k]) ? d[k] : {});
  const p = x('plan');
  const [entree, stop, objectif] = [p['entree'], p['stop'], p['objectif']];
  if (!(nombre(entree) && nombre(stop) && nombre(objectif) && stop < entree && entree < objectif))
    o.push('plan : le stop, l entree, l objectif, dans cet ordre');
  else if (!ordreDe(avenirsDe({ entree, stop, objectif }), { entree, stop, objectif }))
    o.push('plan : un avenir au stop et un a l objectif, au moins');
  if (!Number.isInteger(d['tirage'])) o.push('tirage : un nombre entier');
  for (const k of NOMS) if (!mot(x('noms')[k], 32)) o.push(`nom ${k} : 32 signes au plus`);
  for (const k of GESTES) if (!mot(x('gestes')[k], 80)) o.push(`geste ${k} : son nom`);
  for (const k of ['stop', 'objectif', 'vingt'])
    if (!phrase(x('avenirs')[k])) o.push(`avenirs ${k} : une phrase`);
  for (const k of DOUBLER)
    if (!(k === 'bouton' ? mot(x('doubler')[k], 28) : phrase(x('doubler')[k])))
      o.push(`doubler ${k} : ses mots`);
  if (!liste(x('doubler')['baisses'], 3, phrase))
    o.push('doubler baisses : aucun, un seul, plusieurs');
  for (const [k, marque] of [['plusieurs', '{n}'], ['encore', '{r}'], ['plancher', '{r}']] as const) // prettier-ignore
    if (!String(x('doubler')[k]).includes(marque)) o.push(`doubler ${k} : la place de ${marque}`);
  for (const k of ['decisions', 'resultats'])
    if (!liste(d[k], 2, (v) => mot(v, 24))) o.push(`${k} : deux noms`);
  if (!liste(d['cases'], 2, (l) => liste(l, 2, (v) => mot(v, 40))))
    o.push('cases : deux lignes de deux');
  if (!phrase(d['ligne'])) o.push('ligne : une phrase');
  const cas = d['cas'];
  const bools = (t: Record<string, unknown>) =>
    ['gagne', 'bonne', 'plan'].every((k) => typeof t[k] === 'boolean');
  if (!liste(cas, 3, (t) => objet(t) && bools(t) && phrase(t['oui']) && phrase(t['non'])))
    o.push('cas : trois, avec leur case, leur plan et leurs deux phrases');
  else {
    const [t] = cas as Trade[];
    // The light of the first one comes from the account that doubled and won.
    if (!t?.gagne || t.bonne) o.push('cas : le premier a gagne, par une mauvaise decision');
  }
  for (const k of SIEN) if (!phrase(x('sien')[k])) o.push(`sien ${k} : une phrase`);
  if (!liste(x('sien')['sansPlan'], 2, phrase)) o.push('sien sansPlan : gagnant, puis perdant');
  if (!liste(x('sien')['coherent'], 2, (l) => liste(l, 2, phrase)))
    o.push('sien coherent : deux lignes de deux');
  if (!liste(d['retours'], 4, (v) => mot(v, 14))) o.push('retours : quatre noms');
  const etats = Object.entries(x('etats'));
  const joue = etats.map(([, e]) => (objet(e) ? e['joue'] : null));
  // He may write in this card, or not: its question also waits under the last sheet.
  const voulus = JEUX.filter((j) => j !== 'ecrit' || joue.includes(j));
  if (joue.length !== voulus.length || voulus.some((j) => !joue.includes(j)))
    o.push(`etats : chaque jeu une fois (${voulus.join(', ')})`);
  for (const [id, e] of moments ? etats : []) {
    const j = JEUX.find((q) => objet(e) && q === e['joue']);
    const m = moments?.find((q) => q.id === id);
    const gestes = m ? (m.pas.length > 0 ? m.pas : [m]).map((q) => q.geste) : [];
    if (!j || !m) continue;
    if (A_LA_MAIN.includes(j) && gestes.some((g) => g?.type !== 'scene'))
      o.push(`etat ${id} : un geste sur la scene`);
    if (j === 'cases' && gestes.length !== 3) o.push(`etat ${id} : un pas par trade`);
    if (j === 'passe' && !(gestes[0]?.type === 'choix' && gestes[0].libre))
      o.push(`etat ${id} : un choix libre`);
    if (j === 'gagnant' || j === 'perdant') {
      const g = gestes[0];
      const n = g?.type === 'fiche' ? g.champs.map((c) => c.options.length).join() : '';
      if (n !== '2,4,4') o.push(`etat ${id} : le plan, qui a decide, pendant le trade`);
    }
  }
  return o;
}
