/**
 * The scene of a card: one stage that stays, one idea per moment, a gesture that answers. One reader for the app and for the
 * loader of the course (scripts/pedagogie/lib/dessins.mjs imports this very file), so what it imports at run time is as pure
 * as itself, and named with its ending: the bounds, and the judge of each actor (scene-juges/). The blocks are read, refused
 * by name, then handed to the screen ; the words live in the course, never here.
 *
 * A card in scene opens on its stage, then gives its moments. What stands under a moment, up to the next one, is the
 * written course of that moment, in the blocks a card already knows: it is what « Aller plus loin » unfolds.
 *
 *   ::: scene acteur=lumieres
 *   One sentence: what the stage shows, for who does not see it.
 *   @gardes { "name": [0, 5], "word": null }   what the actor keeps for the words (one line of JSON): bounds, or a text ;
 *                                          « "cards": [0, 7, 3] »: a list, three different ones at most, for no word
 *   @donnees { ... }                       what the actor needs (JSON, to the end of the block) ; judged by `JUGES`
 *   :::
 *   ::: moment id=estime
 *   # The title, 12 words at most          @sur a line above it        @chiffre 74 | its unit
 *   The sentence under it, 25 words at most ; **strong**, {estime} his own answer, [estime 0-59] a line said for these only.
 *   @option words | why not                @juste words | why          a judged choice, one right answer
 *   @touche words                          a free choice (no judge) ; « :hausse: words » sets a candle beside any of the three
 *   @touche :bleu: words                   the one the card points at, in blue (a free choice only, once)
 *   @nombre min=0 max=100 depart=10 its unit | its name      @vrai 74 | why      the true one takes its place, both stay said
 *   @case words   @item 2 words | why      one thing at a time, put in its case (the rank of the right one)
 *   @champ question | one | two            a trace, one question at a time ; « @champ {other.1} question | ... » comes filled
 *   @phrase question | example             a short sentence at the end of the trace, optional
 *   @scene instruction   @mesure           the hand works on the stage itself: the actor judges
 *   @laisse name name                      what this work on the stage leaves (names of `@gardes`): without them it is not done
 *   @garde the rule he keeps | a word under it      @suite the button
 *   @source where a number comes from | what this line says once the gesture is done
 *   @pas name [estime 0-59]                the lines under it are a step of this moment: its own words, its own gesture, its
 *                                          answer kept under its name ; said for these answers only when it has a condition.
 *                                          What stands before the first step is shared by all of them
 *   @enchaine                              the answer given and read, the next one comes by itself ; « @enchaine 400 »: after so
 *                                          many milliseconds, when no answer of the moment has a word to read
 *   @mots stop, lot                        words of the trade the stage itself shows here first (glossaire.ts): one touch explains
 *   :::
 *
 * A condition counts a choice from 1, as the author reads it ; the answers are kept from 0. The second question of a trace
 * is named `trace.2`, in a condition as in `{trace.2}`, which writes the words of its answer ; a title may quote one too.
 *
 * How the card is crossed is read from the place of its question (`::: question-libre`), nothing else says it. Under a moment
 * that asks nothing, he writes there and the card is crossed by his text. Under a moment that has a gesture, the card is
 * crossed by the hand: once every gesture is given and kept (`resteADonner`, read by the server on what it keeps). So each of
 * its gestures on the stage says what it leaves (`@laisse`). The question then waits under its gesture as a sentence he may add.
 */
import type { Noeud } from './lecon/schema';
import { fautesDAvenirs } from './scene-juges/avenirs.ts';
import { BORNES_SCENE } from './scene-juges/bornes.ts';
import { fautesDeCercle } from './scene-juges/cercle.ts';
import { jugerCinq } from './scene-juges/cinq.ts';
import { fautesDeCorde } from './scene-juges/corde.ts';
import { fautesDeFoule } from './scene-juges/foule.ts';
import { fautesDeRemonter } from './scene-juges/remonter.ts';
import { fautesDeRiviere } from './scene-juges/riviere.ts';

/** Who can hold the stage (closed list ; components/pedagogie/scene/acteurs has one file for each, a test compares). */
export const ACTEURS = [
  'lumieres',
  'marche',
  // Named ahead of their cards, so the author of a card writes its own file and no shared one.
  'remonter',
  'cinq',
  'corde',
  'foule',
  'cercle',
  'avenirs',
  'riviere',
] as const;
export type NomActeur = (typeof ACTEURS)[number];

export { BORNES_SCENE };

/** The answer a line looks at (`trace.2`: the second question of a trace), and the values it is said for (from 0). */
export interface Si {
  readonly id: string;
  readonly de: number;
  readonly a: number;
}
export interface Ligne {
  readonly si: Si | null;
  readonly texte: string;
}
/** A candle beside an answer that names one: it rises, it falls, it hesitates. */
export const DESSINS_OPTION = ['hausse', 'baisse', 'hesite'] as const;
export interface OptionScene extends Ligne {
  readonly dessin: (typeof DESSINS_OPTION)[number] | null;
  /** The road the card points at, in blue among the others: never on a judged choice, it would give the answer away. */
  readonly phare?: true;
  readonly retour: string;
  readonly juste: boolean;
}
export type Geste =
  | { readonly type: 'choix'; readonly libre: boolean; readonly options: readonly OptionScene[] }
  | {
      readonly type: 'nombre';
      readonly min: number;
      readonly max: number;
      readonly pas: number;
      readonly depart: number;
      readonly unite: string;
      readonly nom: string;
      /** The true one, and why: shown when he goes on, beside his own. */
      readonly vrai: { readonly valeur: number; readonly retour: string } | null;
    }
  | {
      readonly type: 'ranger';
      readonly cases: readonly string[];
      /** `retours`: one for every case, or a single one. */
      readonly items: readonly {
        readonly texte: string;
        readonly bonne: number;
        readonly retours: readonly string[];
      }[];
    }
  | {
      readonly type: 'fiche';
      readonly champs: readonly {
        readonly question: string;
        readonly options: readonly string[];
        /** Already answered elsewhere: `gesture`, `trace.1`, or `card/trace.1`. */
        readonly deja: string | null;
      }[];
    }
  | {
      readonly type: 'scene';
      readonly mesure: boolean;
      readonly consigne: string;
      /** What the actor keeps before he may go on ; empty, the server never sees this gesture. */
      readonly laisse: readonly string[];
    }
  | { readonly type: 'ecrire' };
export interface Moment {
  readonly id: string;
  readonly sur: string;
  readonly titre: string;
  readonly chiffre: { readonly valeur: string; readonly unite: string } | null;
  readonly dit: readonly Ligne[];
  readonly geste: Geste | null;
  readonly garde: readonly Ligne[];
  readonly gardeDit: string;
  readonly source: string;
  /** The same line once the gesture is done ; empty, it does not change. */
  readonly sourceApres: string;
  readonly suite: string;
  readonly enchaine: boolean;
  /** After an answer without a word to read, the next one comes after so many milliseconds ; null, the time to read. */
  readonly delai: number | null;
  /** Words of the trade the stage shows here first (`MOTS_DU_METIER`, glossaire.ts). */
  readonly mots: readonly string[];
  /** The question of the card waits under this gesture: a sentence he may add, never asked. */
  readonly phrase: boolean;
  /** Its steps, one after the other in the same place ; empty, the moment is a single one. */
  readonly pas: readonly Pas[];
  /** The ranks, among the nodes of the card, of the written course of this moment (its production apart). */
  readonly cours: readonly number[];
}
export interface Pas extends Moment {
  /** Passed over when it does not hold. */
  readonly si: Si | null;
}
export type Donnees = Readonly<Record<string, unknown>>;
/**
 * The values an actor keeps (`kit.garde`): the bounds a condition can look at, or a text only (null) ; with a third number,
 * a list of as many different ones at most, in his order, which no word looks at.
 */
export type Bornes = readonly [number, number] | readonly [number, number, number];
export type Gardes = Readonly<Record<string, Bornes | null>>;
export interface Scene {
  readonly acteur: NomActeur;
  /** What the stage shows, in one sentence: the name of the drawing. */
  readonly image: string;
  readonly donnees: Donnees;
  readonly gardes: Gardes;
  readonly moments: readonly Moment[];
  /** Crossed by its gestures ; else by the text he writes. */
  readonly parLaMain: boolean;
}
/** What he answered, by moment ; and what the actor keeps under its own names (`GARDES`). */
export type Reponses = Readonly<Record<string, unknown>>;

/** The names an actor always keeps ; a card adds its own (`@gardes`). */
const GARDES: Partial<Record<NomActeur, Gardes>> = {
  // Where he left his two handles, whether each stands right, and what he aims at for 1 risked.
  marche: { 'prix-stop': null, 'prix-but': null, 'stop-bon': [0, 1], 'but-bon': [0, 1], rr: null },
};

const RE_ID = /^[a-z][a-z0-9-]*$/;
const RE_SI = /^\[([a-z][a-z0-9-]*(?:\.\d)?) (\d{1,4})(?:-(\d{1,4}))?\]\s*(.*)$/;
const RE_CITE = /\{([a-z][a-z0-9-]*(?:\.\d)?)\}/g;
/** An answer given elsewhere: in this card, or in another one, named before a slash. */
const RE_DEJA = /^\{((?:[a-z][a-z0-9-]*\/)?[a-z][a-z0-9-]*(?:\.\d)?)\}\s*(.*)$/;
const RE_MINUTE = /\[\d{6,12} (?:\d{1,2}:)?\d{1,2}:\d{2}\]/;
const mots = (t: string) => t.split(/\s+/).filter((m) => /[\p{L}\p{N}]/u.test(m)).length;
const phrases = (t: string) => t.replace(/\*\*/g, '').split(/(?<=[.!?…])\s+/);
const barres = (t: string) => t.split('|').map((x) => x.trim());
const objet = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** The answer a name leads to: a gesture, or one question of a trace (`trace.2`, counted from 1). */
export const valeurDe = (r: Reponses, nom: string): unknown => {
  const [id = '', rang] = nom.split('.');
  const v = r[id];
  return rang === undefined ? v : Array.isArray(v) ? (v as unknown[])[Number(rang) - 1] : undefined;
};
/** Does this line hold for what he answered ? A line that looks at an answer he has not given yet does not. */
export const tient = (si: Si | null, r: Reponses): boolean => {
  if (!si) return true;
  const v = valeurDe(r, si.id);
  return typeof v === 'number' && v >= si.de && v <= si.a;
};
/** The lines that hold, his answers written in (`dites`, see `enMots`) ; a line that names one he has not given is left out. */
export const lire = (lignes: readonly Ligne[], r: Reponses, dites: Reponses = r): string =>
  lignes
    .filter((l) => tient(l.si, r))
    .flatMap((l) => {
      let manque = false;
      const t = l.texte.replace(RE_CITE, (_, id: string) => {
        const v = dites[id];
        if ((typeof v !== 'number' && typeof v !== 'string') || v === '') manque = true;
        return String(v);
      });
      return manque ? [] : [t];
    })
    .join(' ');
/** The answers offered now. Before any answer (`tout`: the page read without its script), every one of them. */
export const optionsDe = (
  g: Extract<Geste, { type: 'choix' }>,
  r: Reponses,
  tout = false,
): readonly OptionScene[] => g.options.filter((o) => tout || tient(o.si, r));

/** What stands on the screen: a moment, or one of its steps. */
export const vueDe = (m: Moment, k = 0): Moment => m.pas[k] ?? m;
export const vuesDe = (moments: readonly Moment[]): readonly Moment[] =>
  moments.flatMap((m): readonly Moment[] => (m.pas.length > 0 ? m.pas : [m]));
/** The step before (-1) or after (1) this one, among those that hold for what he answered ; null at the end. */
export function pasVoisin(m: Moment, k: number, sens: 1 | -1, r: Reponses): number | null {
  for (let i = k + sens; i >= 0 && i < m.pas.length; i += sens)
    if (tient(m.pas[i]!.si, r)) return i;
  return null;
}
/** The name under which the tab keeps that the true number has been shown. */
export const VU = (id: string): string => `vu:${id}`;
/** A trace as it opens: what he answered elsewhere already in its place, everything else still to say. */
export const ouvrirFiche = (
  g: Extract<Geste, { type: 'fiche' }>,
  r: Reponses,
): readonly (number | null)[] =>
  g.champs.map((c) => {
    const v = c.deja === null ? null : valeurDe(r, c.deja);
    return nombre(v) && Number.isInteger(v) && v >= 0 && v < c.options.length ? v : null;
  });
/** His answers as he arrives on this moment: a trace that asks what he has already said opens with it in its place. */
export const enArrivant = (
  { id, geste: g }: Moment,
  r: Reponses,
  ailleurs: Reponses = {},
): Reponses =>
  g?.type === 'fiche' && r[id] === undefined && g.champs.some((c) => c.deja !== null)
    ? { ...r, [id]: ouvrirFiche(g, { ...ailleurs, ...r }) }
    : r;
/** His answers as the words write them: a choice by its words, a question of a trace by its own, a number as it is. */
export function enMots(moments: readonly Moment[], r: Reponses): Reponses {
  const dites: Record<string, unknown> = { ...r };
  for (const { id, geste: g } of vuesDe(moments)) {
    const v = r[id];
    if (g?.type === 'choix') dites[id] = nombre(v) ? optionsDe(g, r)[v]?.texte : undefined;
    if (g?.type === 'fiche' && Array.isArray(v))
      (v as unknown[]).forEach((x, k) => {
        dites[`${id}.${k + 1}`] = nombre(x) ? g.champs[k]?.options[x] : x;
      });
  }
  return dites;
}

/** What a condition may look at: the bounds of each answer already asked (null: words only), and which ones are a choice. */
interface Sources {
  readonly bornes: Map<string, readonly [number, number] | null>;
  readonly choix: Set<string>;
  readonly ids: Set<string>;
  /** The names of the actor that leave the card: what `@laisse` may ask for. */
  readonly laissables: ReadonlySet<string>;
}
/** From now on, the words that follow may look at what this one asked. */
function inscrire({ id, geste: g }: Moment, { bornes, choix, ids }: Sources, dire: Dire): void {
  if (ids.has(id)) dire(`moment ${id} : deux fois`);
  else if (bornes.has(id)) dire(`moment ${id} : un nom de l acteur`);
  ids.add(id);
  if (g?.type === 'choix') {
    choix.add(id);
    // Offered under conditions, the answers are counted for one value: the first one named.
    const v = g.options.find((o) => o.si)?.si?.de ?? 0;
    const la = g.options.filter((o) => !o.si || (v >= o.si.de && v <= o.si.a));
    bornes.set(id, [0, la.length - 1]);
  } else if (g?.type === 'nombre') bornes.set(id, [g.min, g.max]);
  else if (g?.type === 'fiche') {
    g.champs.forEach((c, k) => {
      choix.add(`${id}.${k + 1}`);
      bornes.set(`${id}.${k + 1}`, [0, c.options.length - 1]);
    });
  }
}

type Dire = (faute: string) => void;
/** One moment, and its steps. `sources`: what the moments before it have asked. */
function lireMoment(
  bloc: { readonly attributs: Readonly<Record<string, string>>; readonly texte: string },
  sources: Sources,
  dire: Dire,
): Moment {
  const B = BORNES_SCENE;
  const id = bloc.attributs['id'] ?? '';
  const faute = (f: string) => dire(`moment ${id || '(sans id)'} : ${f}`);
  for (const k of Object.keys(bloc.attributs)) if (k !== 'id') faute(`attribut inconnu : ${k}`);
  const [tete = '', ...suites] = bloc.texte.split(/^[ \t]*@pas\b/m);
  if (suites.length === 0) {
    const m = lireLignes(id, tete, sources, dire, null);
    inscrire(m, sources, dire);
    return m;
  }
  if (suites.length < B.pasMin || suites.length > B.pasMax)
    faute(`pas : ${B.pasMin} a ${B.pasMax}`);
  const commun = lireLignes(id, tete, sources, dire, 'commun');
  if (commun.geste || commun.chiffre || commun.garde.length > 0)
    faute('pas : le geste, le chiffre et la regle vont dans un pas');
  const pas = suites.map((texte, k): Pas => {
    const [entete = '', ...lignes] = texte.split('\n');
    const [, nom = '', condition = ''] = /^\s*(\S*)\s*(.*)$/.exec(entete) ?? [];
    const { si, texte: reste } = lireLigne(condition, sources, faute, 'pas');
    if (reste) faute(`pas ${nom} : son nom, puis sa condition`);
    if (k === 0 && si) faute('pas : le premier vaut pour tous');
    const p = lireLignes(nom, lignes.join('\n'), sources, dire, commun);
    inscrire(p, sources, dire);
    return { ...p, si };
  });
  inscrire({ ...commun, geste: null }, sources, dire);
  return { ...commun, pas };
}

const phraseDe = (t: string, quoi: string, sources: Sources, faute: Dire): string => {
  if (/<[a-z/!]/i.test(t)) faute(`${quoi} : aucune balise`);
  if (RE_MINUTE.test(t)) faute(`${quoi} : une minute va dans le cours du moment`);
  for (const p of phrases(t))
    if (mots(p) > BORNES_SCENE.phraseMots)
      faute(`${quoi} : ${BORNES_SCENE.phraseMots} mots par phrase au plus : ${p}`);
  for (const [, x] of t.matchAll(RE_CITE))
    if (!sources.bornes.has(x!)) faute(`${quoi} : reponse inconnue : {${x}}`);
  return t;
};
/** A line and its condition. A choice is counted from 1 by the author, and kept from 0. */
function lireLigne(t: string, sources: Sources, faute: Dire, quoi: string): Ligne {
  const m = RE_SI.exec(t);
  if (!m) return { si: null, texte: phraseDe(t, quoi, sources, faute) };
  const source = m[1]!;
  const un = sources.choix.has(source) ? 1 : 0;
  const de = Number(m[2]) - un;
  const a = Number(m[3] ?? m[2]) - un;
  const bornes = sources.bornes.get(source);
  if (!bornes || a < de || de < bornes[0] || a > bornes[1])
    faute(`${quoi} : condition hors de la reponse : ${t.slice(0, t.indexOf(']') + 1)}`);
  return { si: { id: source, de, a }, texte: phraseDe(m[4]!, quoi, sources, faute) };
}

/** The lines of a moment or of a step, judged one by one. `commun`: what a step takes from its moment, or this very part. */
function lireLignes(
  id: string,
  texte: string,
  sources: Sources,
  dire: Dire,
  commun: Moment | 'commun' | null,
): Moment {
  const B = BORNES_SCENE;
  const faute = (f: string) => dire(`moment ${id || '(sans id)'} : ${f}`);
  if (!RE_ID.test(id)) faute('id en minuscules');

  const rangUn = (source: string) => (sources.choix.has(source) ? 1 : 0);
  const phrase = (t: string, quoi: string) => phraseDe(t, quoi, sources, faute);
  const signes = (t: string, max: number, quoi: string) => {
    if (!t) faute(`${quoi} vide`);
    if (t.length > max) faute(`${quoi} : ${max} signes au plus : ${t}`);
    return phrase(t, quoi);
  };
  const ligne = (t: string, quoi: string) => lireLigne(t, sources, faute, quoi);

  const lu = {
    sur: '',
    titre: '',
    source: '',
    sourceApres: '',
    suite: '',
    gardeDit: '',
    consigne: '',
  };
  let chiffre: Moment['chiffre'] = null;
  let mesure = false;
  let enchaine = false;
  let delai: number | null = null;
  let laisse: string[] = [];
  let termes: string[] = [];
  let vrai: { valeur: number; retour: string } | null = null;
  let nombre: Extract<Geste, { type: 'nombre' }> | null = null;
  const dit: Ligne[] = [];
  const garde: Ligne[] = [];
  const options: OptionScene[] = [];
  const libres: OptionScene[] = [];
  const cases: string[] = [];
  const items: { texte: string; bonne: number; retours: string[] }[] = [];
  const champs: { question: string; options: string[]; deja: string | null }[] = [];
  let main = false;
  const seule = (k: keyof typeof lu, t: string) => {
    if (lu[k]) faute(`deux lignes ${k}`);
    if (!t) faute(`${k} vide`);
    lu[k] = t;
  };
  for (const l of texte
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)) {
    if (l.startsWith('#')) {
      seule('titre', phrase(l.replace(/^#+\s*/, ''), 'titre'));
      if (mots(lu.titre) > B.titreMots) faute(`titre : ${B.titreMots} mots au plus`);
      continue;
    }
    if (!l.startsWith('@')) {
      dit.push(ligne(l, 'phrase'));
      continue;
    }
    const [, cle = '', reste = ''] = /^@(\S+)\s*(.*)$/.exec(l) ?? [];
    const [a = '', ...suite] = barres(reste);
    if (cle === 'sur') seule('sur', phrase(reste, 'sur'));
    else if (cle === 'source') {
      seule('source', phrase(a, 'source'));
      if (suite[0]) seule('sourceApres', phrase(suite[0], 'source'));
    } else if (cle === 'enchaine') {
      enchaine = true;
      if (reste) delai = Number(reste);
      if (delai !== null && !(/^\d+$/.test(reste) && delai <= B.delaiMax))
        faute(`enchaine : des millisecondes, ${B.delaiMax} au plus`);
    } else if (cle === 'mots')
      termes = reste
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
    else if (cle === 'laisse') {
      laisse = reste.split(/\s+/).filter(Boolean);
      for (const x of laisse.length > 0 ? laisse : [''])
        if (!sources.laissables.has(x))
          faute(`laisse : ${x || 'aucun nom'}, absent de @gardes ou sans bornes`);
    } else if (cle === 'suite') seule('suite', signes(reste, B.boutonSignes, 'suite'));
    else if (cle === 'chiffre') {
      if (chiffre) faute('deux lignes chiffre');
      if (!/\d/.test(a) || !suite[0]) faute('chiffre : un nombre, puis son unite');
      chiffre = { valeur: a, unite: phrase(suite[0] ?? '', 'chiffre') };
    } else if (cle === 'garde') {
      garde.push(ligne(a, 'garde'));
      if (suite[0]) seule('gardeDit', phrase(suite[0], 'garde'));
    } else if (cle === 'option' || cle === 'juste' || cle === 'touche') {
      const lue = ligne(a, 'option');
      const [, nom, apres] = /^:([a-z]+):\s*(.*)$/.exec(lue.texte) ?? [];
      const dessin = DESSINS_OPTION.find((x) => x === nom) ?? null;
      const phare = nom === 'bleu';
      if (nom !== undefined && !dessin && !phare) faute(`option : dessin inconnu : ${nom}`);
      if (phare && cle !== 'touche') faute('option : bleu sur un choix juge');
      if (phare && libres.some((o) => o.phare)) faute('option : deux reponses en bleu');
      const { si, texte } = { si: lue.si, texte: apres ?? lue.texte };
      signes(texte, B.optionSignes, 'option');
      const retour = phrase(suite[0] ?? '', 'retour');
      // A judged answer always says why: that is the whole point of the gesture.
      if (cle !== 'touche' && !retour) faute(`option sans retour : ${texte}`);
      (cle === 'touche' ? libres : options).push({
        si,
        texte,
        dessin,
        ...(phare ? { phare } : {}),
        retour,
        juste: cle === 'juste',
      });
    } else if (cle === 'nombre') {
      const n: Record<string, number> = { min: NaN, max: NaN, depart: NaN, pas: 1 };
      const unite = a.replace(/^((?:[a-z]+=\d+\s*)+)/, (debut) => {
        for (const [, k, v] of debut.matchAll(/([a-z]+)=(\d+)/g))
          if (k! in n) n[k!] = Number(v);
          else faute(`nombre : reglage inconnu : ${k}`);
        return '';
      });
      const { min, max, depart, pas } = n as {
        min: number;
        max: number;
        depart: number;
        pas: number;
      };
      if (!(min < max && min <= depart && depart <= max && pas > 0 && pas <= max - min))
        faute('nombre : min, max et depart, dans cet ordre de grandeur');
      if (!unite || !suite[0]) faute('nombre : son unite, puis son nom');
      if (nombre) faute('deux gestes');
      nombre = {
        type: 'nombre',
        min,
        max,
        pas,
        depart,
        unite,
        nom: phrase(suite[0] ?? '', 'nombre'),
        vrai: null,
      };
    } else if (cle === 'vrai') {
      if (vrai) faute('deux lignes vrai');
      if (!/^\d+$/.test(a) || !suite[0]) faute('vrai : le nombre, puis pourquoi');
      vrai = { valeur: Number(a), retour: phrase(suite[0] ?? '', 'vrai') };
    } else if (cle === 'case') cases.push(signes(reste, B.caseSignes, 'case'));
    else if (cle === 'item') {
      const m = /^(\d)\s+(.+)$/.exec(a);
      if (!m) faute('item : le rang de sa case, puis ses mots');
      if (!suite[0]) faute(`item sans retour : ${a}`);
      items.push({
        texte: phrase(m?.[2] ?? '', 'item'),
        bonne: Number(m?.[1] ?? 0) - 1,
        retours: suite.map((x) => phrase(x, 'retour')),
      });
    } else if (cle === 'champ') {
      const [, deja = null, question = a] = RE_DEJA.exec(a) ?? [];
      const options = suite.map((x) => signes(x, B.caseSignes, 'champ'));
      // What fills it counts the same answers, in the same order ; another card is out of sight from here.
      if (deja && !deja.includes('/')) {
        if (!sources.choix.has(deja)) faute(`champ : reponse inconnue : {${deja}}`);
        else if (sources.bornes.get(deja)![1] !== options.length - 1)
          faute(`champ : autant de choix que {${deja}}`);
      }
      champs.push({ question: phrase(question, 'champ'), options, deja });
    } else if (cle === 'scene') {
      main = true;
      seule('consigne', phrase(reste, 'scene'));
    } else if (cle === 'mesure') mesure = true;
    else faute(`ligne inconnue : @${cle}`);
  }

  if (commun && commun !== 'commun') {
    for (const k of ['sur', 'titre', 'source', 'sourceApres', 'suite'] as const)
      lu[k] ||= commun[k];
    enchaine ||= commun.enchaine;
    delai ??= commun.delai;
  }
  if (commun !== 'commun' && !lu.titre && !chiffre && !lu.sur)
    faute('un titre, un chiffre ou une ligne au-dessus');
  if (mesure && !main) faute('mesure sans geste sur la scene');
  if (laisse.length > 0 && !main) faute('laisse sans geste sur la scene');
  if (options.length > 0 && libres.length > 0)
    faute('un choix se juge ou reste libre, jamais les deux');
  // What is offered for each value of the answer it looks at: always enough of them, and one right answer.
  const tous = [...options, ...libres];
  const vues = [...new Set(tous.flatMap((o) => (o.si ? [o.si.id] : [])))];
  if (vues.length > 1) faute('options : une seule reponse regardee');
  const [min, max] = (vues[0] && sources.bornes.get(vues[0])) || [0, 0];
  for (let v = min; tous.length > 0 && v <= max; v++) {
    const la = tous.filter((o) => !o.si || (v >= o.si.de && v <= o.si.a));
    const quand = vues[0] ? ` (${vues[0]} ${v + rangUn(vues[0])})` : '';
    if (la.length < B.optionsMin || la.length > B.optionsMax)
      faute(`options : ${B.optionsMin} a ${B.optionsMax}${quand}`);
    const justes = la.filter((o) => o.juste).length;
    if (options.length > 0 && justes !== 1)
      faute(`${justes ? 'geste a plusieurs justes' : 'geste sans juste'}${quand}`);
    if (new Set(la.map((o) => o.texte)).size !== la.length) faute(`option en double${quand}`);
  }
  // A rule kept only under conditions must have its words for every answer.
  for (const s of new Set(garde.flatMap((l) => (l.si ? [l.si.id] : [])))) {
    const b = sources.bornes.get(s);
    if (!b || garde.some((l) => !l.si)) continue;
    for (let v = b[0]; v <= b[1]; v++)
      if (!garde.some((l) => l.si?.id === s && v >= l.si.de && v <= l.si.a))
        faute(`garde : rien a dire pour ${s} ${v + rangUn(s)}`);
  }
  if (cases.length > 0 || items.length > 0) {
    if (cases.length < 2 || cases.length > 3) faute('case : deux ou trois');
    if (items.length < 2) faute('item : deux au moins');
    for (const i of items) {
      if (!(i.bonne >= 0 && i.bonne < cases.length)) faute(`geste sans juste : ${i.texte}`);
      if (i.retours.length !== 1 && i.retours.length !== cases.length)
        faute(`item : un retour, ou un par case : ${i.texte}`);
    }
  }
  if (champs.length > B.champsMax) faute(`champ : ${B.champsMax} au plus`);
  for (const c of champs)
    if (c.options.length < 2 || !c.question) faute('champ : une question, deux choix');

  const gestes: Geste[] = [];
  if (tous.length > 0) gestes.push({ type: 'choix', libre: options.length === 0, options: tous });
  if (vrai && !(nombre && vrai.valeur >= nombre.min && vrai.valeur <= nombre.max))
    faute('vrai : entre les bornes du nombre de ce moment');
  if (nombre) gestes.push({ ...nombre, vrai });
  if (cases.length > 0 || items.length > 0) gestes.push({ type: 'ranger', cases, items });
  if (champs.length > 0) gestes.push({ type: 'fiche', champs });
  if (main) gestes.push({ type: 'scene', mesure, consigne: lu.consigne, laisse });
  if (gestes.length > 1) faute('un seul geste par moment');
  const geste = gestes[0] ?? null;
  if (enchaine && commun !== 'commun' && geste?.type !== 'choix')
    faute('enchaine : apres un choix seulement');
  if (delai !== null && tous.some((o) => o.retour))
    faute('enchaine : une reponse dit une phrase, le temps de la lire ne se regle pas');
  if (lu.sourceApres && commun !== 'commun' && !geste) faute('source : rien ne la change');
  const { consigne: _consigne, ...reste } = lu;
  return { id, ...reste, chiffre, dit, garde, geste, enchaine, delai, mots: termes, phrase: false, pas: [], cours: [] }; // prettier-ignore
}

/**
 * The card as a scene, and everything that refuses it ; null without a fault for a card that carries none: it stays exactly
 * what it is. The nodes are those of the whole card, in the order of its file.
 */
export function lireScene(noeuds: readonly Noeud[]): {
  readonly scene: Scene | null;
  readonly fautes: readonly string[];
} {
  const type = (n: Noeud) => (n.nature === 'bloc' ? n.bloc.type : 'texte');
  if (!noeuds.some((n) => ['scene', 'moment'].includes(type(n))))
    return { scene: null, fautes: [] };
  const fautes: string[] = [];
  const dire = (f: string) => fautes.push(f);
  const tete = noeuds[0];
  if (tete?.nature !== 'bloc' || tete.bloc.type !== 'scene') {
    dire('scene : le premier bloc de la carte');
    return { scene: null, fautes };
  }
  if (noeuds.filter((n) => type(n) === 'scene').length > 1) dire('scene : une seule par carte');
  const acteur = ACTEURS.find((a) => a === tete.bloc.attributs['acteur']);
  if (!acteur) dire(`scene : acteur inconnu (${ACTEURS.join(', ')})`);
  for (const k of Object.keys(tete.bloc.attributs))
    if (k !== 'acteur') dire(`scene : attribut inconnu : ${k}`);
  const [debut = '', brut] = tete.bloc.texte.split(/^\s*@donnees\b/m).map((x) => x.trim());
  const [image = '', gardees] = debut.split(/^\s*@gardes\b/m).map((x) => x.trim());
  if (!image || image.startsWith('@')) dire('scene : une phrase qui dit ce que la scene montre');
  let donnees: Donnees = {};
  if (brut !== undefined)
    try {
      const lues: unknown = JSON.parse(brut);
      if (objet(lues)) donnees = lues;
      else dire('scene : donnees illisibles');
    } catch {
      dire('scene : donnees illisibles');
    }
  // A picture is a file of the app, never bytes carried by every card.
  if (/"\s*(?:data:|https?:)/i.test(brut ?? ''))
    dire('scene : une image se nomme, elle ne se porte pas dans la carte');
  const gardes: Gardes = { ...(acteur && GARDES[acteur]), ...lireGardes(gardees, dire) };
  const listes = Object.keys(gardes).filter((k) => gardes[k]?.length === 3);

  const sources: Sources = {
    bornes: new Map(
      Object.entries(gardes).flatMap(([k, b]) => (b?.length === 3 ? [] : [[k, b] as const])),
    ),
    choix: new Set(),
    ids: new Set(listes),
    laissables: new Set(Object.keys(gardes).filter((k) => gardes[k] !== null)),
  };
  const moments: Moment[] = [];
  let production = 0;
  for (const [i, n] of noeuds.entries()) {
    if (i === 0) continue;
    if (n.nature === 'bloc' && n.bloc.type === 'moment') {
      const m = lireMoment(n.bloc, sources, dire);
      moments.push(m);
      continue;
    }
    const m = moments.at(-1);
    if (!m) {
      dire('scene : un moment avant le premier paragraphe du cours');
      continue;
    }
    if (n.nature === 'bloc' && n.bloc.type === 'question-libre' && !n.bloc.attributs['moment']) {
      production += 1;
      moments[moments.length - 1] =
        m.geste || m.pas.length > 0 ? { ...m, phrase: true } : { ...m, geste: { type: 'ecrire' } };
      continue;
    }
    moments[moments.length - 1] = { ...m, cours: [...m.cours, i] };
  }
  const B = BORNES_SCENE;
  if (moments.length < B.momentsMin || moments.length > B.momentsMax)
    dire(`moments : ${B.momentsMin} a ${B.momentsMax}`);
  if (production !== 1) dire('scene : un moment porte la question de la carte');
  // Crossed by the hand: what he does must leave something, or the server would say the card done without it. It leaves as he
  // goes on ; from the last moment he never does, so only a gesture on the stage may stand there, which leaves when it is made.
  const porte = moments.find((m) => m.phrase);
  if (porte && !vuesDe([porte]).some(laisseUneReponse))
    dire(
      `moment ${porte.id} : son geste ne laisse aucune reponse (@laisse), la carte ne se franchirait jamais`,
    );
  if (porte)
    for (const v of vuesDe(moments))
      if (v !== porte && v.geste?.type === 'scene' && v.geste.laisse.length === 0)
        dire(`moment ${v.id} : un geste sur la scene sans @laisse, le serveur ne le verrait pas`);
  if (
    porte &&
    vuesDe([moments.at(-1)!]).some((v) => laisseUneReponse(v) && v.geste?.type !== 'scene')
  )
    dire(
      'scene : franchie par la main, son dernier moment ne laisse rien, sauf un geste sur la scene',
    );
  if (acteur) {
    const graphiques = new Map(
      noeuds.flatMap((n) =>
        n.nature === 'bloc' && n.bloc.type === 'graphique'
          ? [[n.bloc.attributs['id'] ?? '', bougiesDe(n.bloc.texte)] as const]
          : [],
      ),
    );
    for (const f of JUGES[acteur](donnees, moments, graphiques)) dire(`${acteur} : ${f}`);
  }
  return fautes.length > 0 || !acteur
    ? { scene: null, fautes }
    : {
        scene: { acteur, image, donnees, gardes, moments, parLaMain: porte !== undefined },
        fautes,
      };
}

/** The names this card's actor keeps, declared in its head: `{ "cru": [0, 5], "mot": null }`. */
function lireGardes(brut: string | undefined, dire: Dire): Gardes {
  if (brut === undefined) return {};
  let lues: unknown = null;
  try {
    lues = JSON.parse(brut);
  } catch {
    // Said below.
  }
  const bonnes =
    objet(lues) &&
    Object.entries(lues).every(
      ([k, v]) =>
        RE_ID.test(k) &&
        (v === null ||
          ((nombres(v, 2) || (nombres(v, 3) && Number.isInteger(v[2]) && v[2]! >= 1)) &&
            v[0]! <= v[1]!)),
    );
  if (!bonnes) dire('scene : gardes illisibles');
  return bonnes ? (lues as Gardes) : {};
}

/** The words of a moment a member reads: neither the names of its lines, nor their conditions. */
export const motsDuMoment = (texte: string): string =>
  texte
    .replace(/^[ \t]*@(?:laisse|enchaine|mots)\b.*$/gm, ' ')
    .replace(/^[ \t]*@(?:nombre(?:\s+[a-z]+=\d+)*|pas\s+\S+|champ\s+\{\S+\}|\S+)/gm, ' ')
    .replace(/\[[a-z][a-z0-9-]*(?:\.\d)? \d+(?:-\d+)?\]|:[a-z]+:|[|#]/g, ' ');

const bougiesDe = (texte: string) =>
  texte
    .split('\n')
    .filter((l) => /^\s*@bougies\b/.test(l))
    .flatMap((l) => l.trim().split(/\s+/).slice(1)).length;

// ---------------------------------------------------------------------------------------------
// What each actor needs, judged before it is ever drawn: a state for every moment, and no name that leads nowhere.

type Juge = (
  d: Donnees,
  moments: readonly Moment[],
  /** The charts of the card: how many candles each one holds. */
  graphiques: ReadonlyMap<string, number>,
) => string[];

const nombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const nombres = (v: unknown, n: number): v is number[] =>
  Array.isArray(v) && v.length === n && v.every(nombre);
/** A state for each moment and none for a moment that does not exist ; its keys are known. */
function etatsDe(
  d: Donnees,
  moments: readonly Moment[],
  cles: readonly string[],
): { readonly etats: [string, Record<string, unknown>][]; readonly fautes: string[] } {
  const fautes: string[] = [];
  const lus = objet(d['etats']) ? Object.entries(d['etats']) : [];
  for (const m of moments) if (!lus.some(([k]) => k === m.id)) fautes.push(`etat absent : ${m.id}`);
  const etats: [string, Record<string, unknown>][] = [];
  for (const [k, e] of lus) {
    if (!moments.some((m) => m.id === k)) fautes.push(`etat sans moment : ${k}`);
    if (!objet(e)) fautes.push(`etat illisible : ${k}`);
    else {
      for (const c of Object.keys(e))
        if (!cles.includes(c)) fautes.push(`etat ${k} : inconnu : ${c}`);
      etats.push([k, e]);
    }
  }
  return { etats, fautes };
}
/** Labels and answers written in the data obey the same bounds as those of a moment. */
const etiquette = (v: unknown): v is string =>
  typeof v === 'string' && v.trim() !== '' && v.length <= BORNES_SCENE.etiquetteSignes;
const dite = (v: unknown): v is string =>
  typeof v === 'string' &&
  v.trim() !== '' &&
  !/<[a-z/!]/i.test(v) &&
  phrases(v).every((p) => mots(p) <= BORNES_SCENE.phraseMots);

/** `lumieres`: a hundred points, one for each account (acteurs/lumieres.ts draws these states). */
export const FORMES_LUMIERES = ['carre', 'trois'] as const;
export interface EtatLumieres {
  /** Where the points stand ; kept from the moment before when absent. */
  readonly forme?: (typeof FORMES_LUMIERES)[number];
  /** They come from far away: the opening. */
  readonly vient?: boolean;
  /** How many go out ; a second number leaves those between the two half lit. */
  readonly perdus?: readonly number[];
  /** The gesture of this moment, a number, puts out as many. */
  readonly suitNombre?: boolean;
  /** Only the group he chose at that moment stays lit. */
  readonly suit?: string;
  /** One point stays, him. */
  readonly seul?: boolean;
  /** The number of the moment counts up from zero. */
  readonly compte?: boolean;
}
export interface DonneesLumieres {
  /** The names of the three groups. */
  readonly noms?: readonly string[];
  readonly etats: Readonly<Record<string, EtatLumieres>>;
}
const jugerLumieres: Juge = (d, moments) => {
  const { etats, fautes } = etatsDe(d, moments, [
    'forme',
    'vient',
    'perdus',
    'suitNombre',
    'suit',
    'seul',
    'compte',
  ]);
  const noms = d['noms'];
  const nommes = Array.isArray(noms) && noms.length === 3 && noms.every(etiquette);
  if (noms !== undefined && !nommes)
    fautes.push(`noms : trois, ${BORNES_SCENE.etiquetteSignes} signes au plus`);
  for (const [k, e] of etats) {
    const i = moments.findIndex((m) => m.id === k);
    const m = moments[i];
    if (e['forme'] !== undefined && !FORMES_LUMIERES.some((f) => f === e['forme']))
      fautes.push(`etat ${k} : forme inconnue`);
    if (e['forme'] === 'trois' && !nommes) fautes.push(`etat ${k} : trois groupes sans nom`);
    const p = e['perdus'];
    if (
      p !== undefined &&
      !(
        Array.isArray(p) &&
        [1, 2].includes(p.length) &&
        p.every((x) => nombre(x) && x >= 0 && x <= 100) &&
        (p.length === 1 || p[0] < p[1])
      )
    )
      fautes.push(`etat ${k} : perdus, un ou deux nombres de 0 a 100`);
    if (e['suitNombre'] && m?.geste?.type !== 'nombre')
      fautes.push(`etat ${k} : aucun nombre a suivre`);
    if (e['compte'] && !/^\d+$/.test(m?.chiffre?.valeur ?? ''))
      fautes.push(`etat ${k} : aucun chiffre a compter`);
    const suivi = moments.findIndex((x) => x.id === e['suit']);
    const g = moments[suivi]?.geste;
    if (
      e['suit'] !== undefined &&
      !(suivi >= 0 && suivi <= i && g?.type === 'choix' && g.options.length === 3)
    )
      fautes.push(`etat ${k} : suit un choix de trois, pose avant`);
  }
  return fautes;
};

/** `marche`: the candles of a chart of the card, a camera, marks, and two handles (acteurs/marche.ts). */
export interface Bougie {
  readonly o: number;
  readonly h: number;
  readonly l: number;
  readonly c: number;
}
export interface Bande {
  /** Up to this price. */
  readonly a: number;
  readonly dit: string;
  readonly bon?: boolean;
}
export interface Prise {
  readonly depart: number;
  readonly min: number;
  readonly max: number;
  readonly bandes: readonly Bande[];
}
export interface EtatMarche {
  readonly vue?: string;
  readonly foyer?: readonly [number, number];
  readonly dessine?: boolean;
  /** The candles that stay lit, by their rank from 0, and what is left of the others. */
  readonly vif?: readonly [number, number, number];
  readonly zones?: readonly string[];
  readonly niveaux?: readonly string[];
  readonly mouvements?: readonly string[];
  readonly futur?: string;
  readonly chemin?: string;
  readonly nuit?: boolean;
  readonly position?: readonly ('entree' | 'stop' | 'but')[];
  readonly main?: 'stop' | 'but';
  readonly lui?: boolean;
  /** What each answer of the choice shows. */
  readonly choix?: readonly EtatMarche[];
}
export interface DonneesMarche {
  /** The id of the `::: graphique` of the card whose candles are drawn. */
  readonly graphique: string;
  readonly vues?: Readonly<Record<string, { x0: number; x1: number; y0: number; y1: number }>>;
  readonly zones?: Readonly<
    Record<string, { de: number; haut: number; bas: number; nom: string; sens?: 1 | -1 }>
  >;
  readonly niveaux?: Readonly<
    Record<string, { prix: number; de: number; nom: string; court?: string }>
  >;
  readonly mouvements?: Readonly<
    Record<
      string,
      {
        de: [number, number];
        a: [number, number];
        ou: [number, number];
        nom: string;
        bleu?: boolean;
      }
    >
  >;
  /** Candles that were never on the market: always said so on the stage. */
  readonly futurs?: Readonly<Record<string, readonly Bougie[]>>;
  readonly chemins?: Readonly<Record<string, readonly (readonly [number, number])[]>>;
  readonly position?: {
    readonly sens: 1 | -1;
    readonly entree: number;
    readonly stop: Prise;
    readonly but?: Prise;
    readonly lui?: { readonly stop: number; readonly but: number };
  };
  /** The trial before going on: the price comes for a stop set too close. */
  readonly epreuve?: {
    readonly moment: string;
    readonly seuil: number;
    readonly touche: string;
    readonly passe: string;
    readonly ditTouche: string;
    readonly ditPasse: string;
    readonly rejouer: string;
  };
  readonly etats: Readonly<Record<string, EtatMarche>>;
}
const jugerMarche: Juge = (d, moments, graphiques) => {
  const cles = ['vue', 'foyer', 'dessine', 'vif', 'zones', 'niveaux', 'mouvements', 'futur', 'chemin', 'nuit', 'position', 'main', 'lui', 'choix']; // prettier-ignore
  const { etats, fautes } = etatsDe(d, moments, cles);
  const table = (k: string) => (objet(d[k]) ? (d[k] as Record<string, unknown>) : {});
  const connu = (k: string, v: unknown) => typeof v === 'string' && Object.hasOwn(table(k), v);
  for (const k of Object.keys(d))
    if (
      ![
        'graphique',
        'vues',
        'zones',
        'niveaux',
        'mouvements',
        'futurs',
        'chemins',
        'position',
        'epreuve',
        'etats',
        // Which moment fills which sheet: judged with the sheets (`fautesDeFiches`, fiches.ts), whoever holds the stage.
        'fiches',
      ].includes(k)
    )
      // prettier-ignore
      fautes.push(`donnee inconnue : ${k}`);
  if (typeof d['graphique'] !== 'string' || !graphiques.has(d['graphique']))
    fautes.push('graphique : l id d un graphique de la carte');
  for (const [k, v] of Object.entries(table('vues')))
    if (
      !objet(v) ||
      !nombres([v['x0'], v['x1'], v['y0'], v['y1']], 4) ||
      Number(v['x0']) >= Number(v['x1']) ||
      Number(v['y0']) >= Number(v['y1'])
    )
      // prettier-ignore
      fautes.push(`vue ${k} : x0 < x1 et y0 < y1`);
  for (const [k, z] of Object.entries(table('zones')))
    if (
      !objet(z) ||
      !nombres([z['de'], z['haut'], z['bas']], 3) ||
      Number(z['haut']) <= Number(z['bas']) ||
      !etiquette(z['nom'])
    )
      // prettier-ignore
      fautes.push(`zone ${k} : de, haut au-dessus de bas, nom`);
  for (const [k, n] of Object.entries(table('niveaux')))
    if (!objet(n) || !nombres([n['prix'], n['de']], 2) || !etiquette(n['nom']))
      fautes.push(`niveau ${k} : prix, de, nom`);
  for (const [k, n] of Object.entries(table('mouvements')))
    if (
      !objet(n) ||
      ![n['de'], n['a'], n['ou']].every((p) => nombres(p, 2)) ||
      !etiquette(n['nom'])
    )
      fautes.push(`mouvement ${k} : de, a, ou, nom`);
  for (const [k, f] of Object.entries(table('futurs')))
    if (
      !Array.isArray(f) ||
      f.length === 0 ||
      !f.every(
        (b) =>
          objet(b) &&
          nombres([b['o'], b['h'], b['l'], b['c']], 4) &&
          Number(b['h']) >= Math.max(Number(b['o']), Number(b['c'])) &&
          Number(b['l']) <= Math.min(Number(b['o']), Number(b['c'])),
      )
    )
      // prettier-ignore
      fautes.push(`futur ${k} : des bougies o, h, l, c ; le haut et le bas tiennent le corps`);
  for (const [k, c] of Object.entries(table('chemins')))
    if (
      !Array.isArray(c) ||
      c.length < 2 ||
      !c.every((p, i) => nombres(p, 2) && (i === 0 || p[0]! > (c[i - 1] as number[])[0]!))
    )
      // prettier-ignore
      fautes.push(`chemin ${k} : des points qui avancent`);

  const p = objet(d['position']) ? d['position'] : null;
  const prises = new Set<string>();
  if (
    d['position'] !== undefined &&
    (!p || ![1, -1].includes(Number(p['sens'])) || !nombre(p['entree']))
  )
    fautes.push('position : sens 1 ou -1, entree');
  for (const k of ['stop', 'but'] as const) {
    const v = p?.[k];
    if (v === undefined) continue;
    prises.add(k);
    if (
      !objet(v) ||
      !nombres([v['min'], v['depart'], v['max']], 3) ||
      Number(v['min']) > Number(v['depart']) ||
      Number(v['depart']) > Number(v['max']) ||
      !Array.isArray(v['bandes'])
    ) {
      // prettier-ignore
      fautes.push(`${k} : min, depart, max, bandes`);
      continue;
    }
    const b = v['bandes'] as unknown[];
    if (
      !b.every(
        (x, i) =>
          objet(x) &&
          nombre(x['a']) &&
          dite(x['dit']) &&
          (i === 0 || x['a'] > Number((b[i - 1] as Record<string, unknown>)['a'])),
      )
    )
      // prettier-ignore
      fautes.push(`${k} : des bandes qui montent, une phrase de ${BORNES_SCENE.phraseMots} mots au plus chacune`);
    else if (Number((b.at(-1) as Record<string, unknown>)['a']) < Number(v['max']))
      fautes.push(`${k} : la derniere bande va au moins jusqu au max`);
    if (!b.some((x) => objet(x) && x['bon'] === true)) fautes.push(`${k} : geste sans juste`);
  }
  const e = d['epreuve'];
  if (e !== undefined) {
    if (
      !objet(e) ||
      !nombre(e['seuil']) ||
      !connu('chemins', e['touche']) ||
      !connu('chemins', e['passe']) ||
      !dite(e['ditTouche']) ||
      !dite(e['ditPasse']) ||
      !etiquette(e['rejouer'])
    )
      // prettier-ignore
      fautes.push('epreuve : seuil, touche, passe, ditTouche, ditPasse, rejouer');
    else if (!moments.some((m) => m.id === e['moment'])) fautes.push('epreuve : son moment');
  }
  const juger = (k: string, s: Record<string, unknown>) => {
    const f = (x: string) => fautes.push(`etat ${k} : ${x}`);
    if (s['vue'] !== undefined && s['vue'] !== 'tout' && !connu('vues', s['vue']))
      f('vue inconnue');
    if (s['foyer'] !== undefined && !nombres(s['foyer'], 2)) f('foyer : une bougie, un prix');
    if (s['vif'] !== undefined && !nombres(s['vif'], 3)) f('vif : de, a, ce qui reste des autres');
    for (const t of ['zones', 'niveaux', 'mouvements'])
      for (const n of Array.isArray(s[t]) ? (s[t] as unknown[]) : [])
        if (!connu(t, n)) f(`${t} : ${String(n)} inconnu`);
    if (s['futur'] !== undefined && !connu('futurs', s['futur'])) f('futur inconnu');
    if (s['chemin'] !== undefined && !connu('chemins', s['chemin'])) f('chemin inconnu');
    const pose = Array.isArray(s['position']) ? (s['position'] as unknown[]) : [];
    if (pose.some((x) => x !== 'entree' && !prises.has(String(x)))) f('position inconnue');
    if (s['main'] !== undefined && !prises.has(String(s['main']))) f('main sans prise');
    if (s['lui'] === true && !objet(p?.['lui'])) f('lui sans position');
  };
  for (const [k, s] of etats) {
    juger(k, s);
    const g = moments.find((m) => m.id === k)?.geste;
    if (g?.type === 'scene' && s['main'] === undefined)
      fautes.push(`etat ${k} : geste sur la scene sans main`);
    const choix = s['choix'];
    if (choix === undefined) continue;
    if (
      !Array.isArray(choix) ||
      !choix.every(objet) ||
      g?.type !== 'choix' ||
      choix.length !== g.options.length
    )
      fautes.push(`etat ${k} : un etat par option`);
    else choix.forEach((c, i) => juger(`${k}, option ${i + 1}`, c));
  }
  return fautes;
};

/** An actor without a judge of its own: when its data give states, one for each moment, and none that leads nowhere. */
const jugerEtats: Juge = (d, moments) => {
  if (d['etats'] === undefined) return [];
  const tous = objet(d['etats']) ? Object.values(d['etats']).filter(objet) : [];
  return etatsDe(d, moments, [...new Set(tous.flatMap((e) => Object.keys(e)))]).fautes;
};
const JUGES: Record<NomActeur, Juge> = {
  lumieres: jugerLumieres,
  marche: jugerMarche,
  remonter: (d, moments) => [...jugerEtats(d, moments, new Map()), ...fautesDeRemonter(d)],
  cinq: (d, moments) => [...jugerEtats(d, moments, new Map()), ...jugerCinq(d, moments)],
  corde: (d, moments) => [...jugerEtats(d, moments, new Map()), ...fautesDeCorde(d)],
  cercle: (d, moments) => [...jugerEtats(d, moments, new Map()), ...fautesDeCercle(d)],
  foule: (d, moments) => [...jugerEtats(d, moments, new Map()), ...fautesDeFoule(d, moments)],
  avenirs: (d, moments) => [...jugerEtats(d, moments, new Map()), ...fautesDAvenirs(d, moments)],
  riviere: (d, moments) => [...jugerEtats(d, moments, new Map()), ...fautesDeRiviere(d, moments)],
};

// ---------------------------------------------------------------------------------------------
// What the tab keeps of a scene: the moment he reached, by its name, and what he answered.

export interface EtatDeScene {
  readonly n: number;
  /** The step he stands on, in a moment that has some ; absent, the first one. */
  readonly k?: number;
  readonly reponses: Reponses;
}
export const DEPART: EtatDeScene = { n: 0, reponses: {} };

export const ecrireEtat = (moments: readonly Moment[], e: EtatDeScene): string =>
  JSON.stringify({ a: moments[e.n]?.id, p: moments[e.n]?.pas[e.k ?? 0]?.id, r: e.reponses });

/** A list an actor keeps: different ones, each inside its bounds, no more of them than it declares. */
export const estListe = (
  v: unknown,
  [de, a, max]: readonly [number, number, number],
): v is number[] =>
  Array.isArray(v) &&
  v.length > 0 &&
  v.length <= max &&
  new Set(v).size === v.length &&
  v.every((x) => Number.isInteger(x) && x >= de && x <= a);

/** Answers that come from outside the page, kept only when they are still ones this card can give. */
export function trierReponses(moments: readonly Moment[], brut: unknown, gardes: Gardes): Reponses {
  const reponses: Record<string, unknown> = {};
  const rang = (v: unknown, n: number) => nombre(v) && Number.isInteger(v) && v >= 0 && v < n;
  const vues = vuesDe(moments);
  // What the actor kept, then the answers in the order of the card, whatever order they came in: one may choose what another offers.
  const place = ([k]: readonly [string, unknown]) => vues.findIndex((m) => m.id === k);
  const lues = objet(brut) ? Object.entries(brut).sort((x, y) => place(x) - place(y)) : [];
  for (const [k, v] of lues) {
    const g = vues.find((m) => m.id === k)?.geste;
    let bon = false;
    if (g?.type === 'choix') bon = rang(v, optionsDe(g, reponses).length);
    else if (g?.type === 'nombre') bon = nombre(v) && v >= g.min && v <= g.max;
    else if (g?.type === 'ranger')
      bon =
        Array.isArray(v) && v.length <= g.items.length && v.every((x) => rang(x, g.cases.length));
    else if (g?.type === 'fiche')
      bon =
        Array.isArray(v) &&
        v.length <= g.champs.length &&
        v.every((x, i) => x === null || rang(x, g.champs[i]!.options.length));
    else if (!g && Object.hasOwn(gardes, k)) {
      const b = gardes[k];
      bon = b?.length === 3 ? estListe(v, b) : nombre(v) || typeof v === 'string';
    } else if (k.startsWith('vu:')) bon = v === 1 && vues.some((m) => VU(m.id) === k);
    if (bon) reponses[k] = v;
  }
  return reponses;
}

/**
 * The state read back, never trusted: a card rewritten since, a value that is no longer one of its answers, are left out ;
 * and he never comes back further than the first moment that still waits for his gesture.
 */
export function relireEtat(
  moments: readonly Moment[],
  brut: string | null,
  franchie: boolean,
  gardes: Gardes = {},
): EtatDeScene {
  if (!brut) return DEPART;
  let lu: unknown;
  try {
    lu = JSON.parse(brut);
  } catch {
    return DEPART;
  }
  if (!objet(lu) || !objet(lu['r'])) return DEPART;
  const reponses = trierReponses(moments, lu['r'], gardes);
  const atteint = moments.findIndex((m) => m.id === lu['a']);
  const attend = moments.findIndex((m) => !estFait(m, reponses, franchie));
  const n = Math.max(0, attend < 0 ? atteint : Math.min(atteint, attend));
  const { pas } = moments[n]!;
  // On the moment he had reached, the step he had reached ; no further than the first one that waits.
  const la =
    n === atteint
      ? Math.max(
          0,
          pas.findIndex((p) => p.id === lu['p']),
        )
      : 0;
  const premier = pas.findIndex((p) => tient(p.si, reponses) && !estFait(p, reponses, franchie));
  const k = premier < 0 ? la : Math.min(la, premier);
  return { n, ...(k > 0 ? { k } : {}), reponses };
}

/**
 * Where a card opens when this tab knows nothing of it: on the first moment that still waits for him, by the answers the
 * server kept, each one in its place. A gesture waits until its answer is there ; a moment he only reads waits once nothing he
 * has given stands after it, so none is ever skipped unread. A card already done opens at its first image.
 */
export function ouvrirAilleurs(
  moments: readonly Moment[],
  gestes: Reponses,
  franchie: boolean,
  gardes: Gardes = {},
  ailleurs: Reponses = {},
): EtatDeScene {
  const lues = trierReponses(moments, gestes, gardes);
  if (franchie) return { n: 0, reponses: lues };
  // A number is kept once he has gone on: the true one was in front of him.
  const vus = vuesDe(moments).filter(
    ({ id, geste: g }) => g?.type === 'nombre' && g.vrai && nombre(lues[id]),
  );
  const r: Reponses = { ...lues, ...Object.fromEntries(vus.map((v) => [VU(v.id), 1])) };
  const manque = resteADonner(moments, r);
  const attend = moments.findIndex((m) => manque.includes(m.id) || !estFait(m, r, false));
  const jusque = attend < 0 ? moments.length - 1 : attend;
  const touche = (m: Moment) =>
    vuesDe([m]).some(({ id, geste: g }) =>
      (g?.type === 'scene' ? g.laisse : [id]).some((k) => r[k] !== undefined),
    );
  const dernier = moments.slice(0, jusque + 1).reduce((la, m, i) => (touche(m) ? i : la), -1);
  const n = Math.min(dernier + 1, jusque);
  const la = moments[n]!;
  const k = la.pas.findIndex((p) => tient(p.si, r) && !estFait(p, r, false));
  return { n, ...(k > 0 ? { k } : {}), reponses: enArrivant(vueDe(la, k), r, ailleurs) };
}

/**
 * What leaves the card when he goes on: his taps, by the name of their gesture, and the names the actor kept meanwhile. His
 * own sentences never do: a text goes by the one field of the card, whose action knows a word of distress.
 */
export function gestesDe(
  m: Moment,
  r: Reponses,
  gardes: Iterable<string> = [],
): Readonly<Record<string, string | number | readonly number[]>> {
  const valeurs: Record<string, string | number | readonly number[]> = {};
  for (const p of m.pas.length > 0 ? m.pas.filter((x) => tient(x.si, r)) : [m]) {
    const v = r[p.id];
    if (nombre(v)) valeurs[p.id] = v;
    if (Array.isArray(v)) valeurs[p.id] = v.filter(nombre);
  }
  for (const k of gardes) {
    const v = r[k];
    if (nombre(v) || typeof v === 'string') valeurs[k] = v;
    if (Array.isArray(v)) valeurs[k] = v.filter(nombre);
  }
  return valeurs;
}

/** Is the gesture of this moment done ? His right answer, his whole trace, his text sent ; a moment without one always is. */
export function estFait(m: Moment, r: Reponses, franchie: boolean): boolean {
  if (m.pas.length > 0) return m.pas.every((p) => !tient(p.si, r) || estFait(p, r, franchie));
  const g = m.geste;
  const v = r[m.id];
  if (g?.type === 'nombre' && g.vrai) return r[VU(m.id)] === 1;
  if (!g || g.type === 'nombre') return true;
  if (g.type === 'scene') return g.laisse.every((k) => r[k] !== undefined);
  if (g.type === 'ecrire') return franchie;
  if (g.type === 'choix') return nombre(v) && (g.libre || optionsDe(g, r)[v]?.juste === true);
  if (g.type === 'fiche') return Array.isArray(v) && g.champs.every((_, k) => nombre(v[k]));
  return Array.isArray(v) && v.length === g.items.length;
}

/** Does this gesture leave an answer the server can read again ? */
const laisseUneReponse = ({ geste: g }: Moment): boolean =>
  g !== null && g.type !== 'ecrire' && (g.type !== 'scene' || g.laisse.length > 0);

/**
 * The moments of a card crossed by the hand whose answer is not there yet, by their name, in their order ; none, the card is
 * done. The server alone calls it to decide, on what it has kept and read again: a judged choice must be the right one, a
 * trace whole, a number given ; a step passed over for what he answered asks nothing. No gesture is out of its sight: one that
 * leaves nothing is refused with the card (`lireScene`).
 */
export function resteADonner(moments: readonly Moment[], r: Reponses): readonly string[] {
  const donne = (v: Moment): boolean =>
    (v as Partial<Pas>).si && !tient((v as Pas).si, r)
      ? true
      : v.geste?.type === 'nombre'
        ? nombre(r[v.id])
        : estFait(v, r, true);
  return moments.filter((m) => !vuesDe([m]).every(donne)).map((m) => m.id);
}
