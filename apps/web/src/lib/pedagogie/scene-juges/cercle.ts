import type { Donnees } from '../scene';

/** What the actor `cercle` needs, and everything that refuses it by name: a card whose data are false never loads (`JUGES`, scene.ts). */
const JEUX = ['signal', 'recul', 'elargit', 'plan', 'serie', 'fiche', 'raconte', 'seul'] as const; // prettier-ignore
export type Jeu = (typeof JEUX)[number];
/** Two falls of the same size on the same market: the first one is a step back, the second one goes on falling. */
const TRADES = ['premier', 'second'] as const;
export type NomTrade = (typeof TRADES)[number];
/** The names laid on the stage. `moins`: what is lost, its `{n}` written by the actor. */
const MOTS = ['entree', 'entreeDite', 'moins', 'sorti', 'zone', 'stop', 'stopDit', 'raison', 'sortie', 'histoire', 'lui', 'toi', 'gagnes', 'perdus'] as const; // prettier-ignore
export type Mot = (typeof MOTS)[number];
const SOURCES = ['marche', 'systeme', 'exemple'] as const;
export type NomSource = (typeof SOURCES)[number];

export interface Bougie {
  readonly o: number;
  readonly h: number;
  readonly l: number;
  readonly c: number;
}
interface Trade {
  /** The price paid: the close of the candle before `debut`. */
  readonly entree: number;
  /** The rank of the first candle of the trade ; when he is asked ; the end of what is shown. */
  readonly debut: number;
  readonly dit: number;
  readonly fin: number;
  /** Where the one who analysed had put his stop, and where the move he follows began: foot, top, first candle. */
  readonly stop: number;
  readonly zone: readonly [number, number, number];
}
export interface EtatCercle {
  readonly joue: Jeu;
  readonly trade?: NomTrade;
  /** In a moment that has steps: the trade of each one. */
  readonly pas?: Readonly<Record<string, NomTrade>>;
  /** Which answer closes the trade, from 0. */
  readonly coupe?: number;
}
export interface DonneesCercle {
  /** « open,high,low,close », one candle after the other. */
  readonly marche: string;
  /** How far the price goes down for one per cent lost. */
  readonly perte: number;
  readonly cas: Readonly<Record<NomTrade, Trade>>;
  /** One letter for each trade of a system: `g` won, `p` lost ; and its longest run of losses, as the card says it. */
  readonly systeme: string;
  readonly serie: number;
  /** Where the image comes from: whole, then for a narrow screen. */
  readonly source: Readonly<Record<NomSource, readonly [string, string]>>;
  /** What he receives: its name, its order. */
  readonly signal: readonly [string, string];
  readonly poignee: string;
  /** What the circle says as it opens: from which share of the way (0 to 1), and the words ; then what it says once open. */
  readonly decouvre: readonly (readonly [number, string])[];
  readonly ouvert: string;
  /** Why here, where to leave, how long it can lose: in the order of the trace. */
  readonly questions: readonly [string, string, string];
  readonly mots: Readonly<Record<Mot, string>>;
  readonly etats: Readonly<Record<string, EtatCercle>>;
}

const objet = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const nombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const parmi = (liste: readonly string[], v: unknown) => liste.some((x) => x === v);
const mot = (v: unknown, max = 30): v is string =>
  typeof v === 'string' && v.trim() !== '' && v.length <= max && !/<[a-z/!]/i.test(v);
export const bougiesDe = (texte: unknown): Bougie[] =>
  String(texte)
    .trim()
    .split(/\s+/)
    .map((b) => {
      const [o = NaN, h = NaN, l = NaN, c = NaN] = b.split(',').map(Number);
      return { o, h, l, c };
    });
/** The longest run of losses: how many, and from which trade. */
export function serieDe(systeme: string): { readonly n: number; readonly de: number } {
  let [n, de, suite] = [0, 0, 0];
  [...systeme].forEach((x, i) => {
    suite = x === 'p' ? suite + 1 : 0;
    if (suite > n) [n, de] = [suite, i - suite + 1];
  });
  return { n, de };
}
export const pourCent = (d: number, perte: number) => Math.round((d / perte) * 10) / 10;

/**
 * What refuses the data of a card, by its name. The two trades are judged on the candles themselves: the same loss when he is
 * asked, then one that never meets the stop and comes back, one that has met it and goes on. And the system says its own
 * longest run: a picture that would tell another story than its numbers is refused.
 */
export function fautesDeCercle(d: Donnees): string[] {
  const o: string[] = [];
  const x = (k: string): Record<string, unknown> => (objet(d[k]) ? d[k] : {});
  const B = bougiesDe(d['marche']);
  if (!B.every((b) => [b.o, b.h, b.l, b.c].every(nombre) && b.h >= Math.max(b.o, b.c) && b.l <= Math.min(b.o, b.c)))
    o.push('marche : des bougies « ouverture,haut,bas,cloture », le haut et le bas tiennent le corps'); // prettier-ignore
  const perte = d['perte'];
  if (!(nombre(perte) && perte > 0)) o.push('perte : ce que vaut un pour cent');
  for (const k of TRADES) {
    const t = x('cas')[k];
    const f = (m: string) => o.push(`trade ${k} : ${m}`);
    const z = objet(t) ? t['zone'] : null;
    const lus = objet(t) ? ['entree', 'debut', 'dit', 'fin', 'stop'].map((c) => t[c]) : [];
    if (
      lus.length === 0 ||
      !lus.every(nombre) ||
      !(Array.isArray(z) && z.length === 3 && z.every(nombre))
    ) {
      f('entree, debut, dit, fin, stop, zone'); // prettier-ignore
      continue;
    }
    const [entree, debut, dit, fin, stop] = lus as [number, number, number, number, number];
    const [bas, haut, depuis] = z as [number, number, number];
    if (!(debut < dit && dit < fin && fin <= B.length)) f('debut, dit, fin, dans cet ordre');
    if (!(stop < bas && bas < haut && haut < entree && depuis >= 0 && depuis < debut))
      f('le stop sous la zone, la zone sous l entree et avant elle');
    if (B[debut - 1]?.c !== entree) f('l entree est la cloture de la bougie d avant');
    const la = B[dit - 1]?.c ?? NaN;
    if (nombre(perte) && pourCent(entree - la, perte) !== 1) f('un pour cent perdu, a la question');
    const reste = Math.min(...B.slice(debut, fin).map((b) => b.l));
    const bout = B[fin - 1]?.c ?? NaN;
    if (k === 'premier' && !(reste > stop && bout > entree))
      f('le stop jamais touche, et le prix revient au-dessus de l entree');
    if (k === 'second' && !(la < stop && bout < la))
      f('le stop deja touche a la question, et le prix tombe encore');
  }
  const systeme = d['systeme'];
  if (typeof systeme !== 'string' || !/^[gp]{100,300}$/.test(systeme))
    o.push('systeme : g ou p, de 100 a 300 trades');
  else if (serieDe(systeme).n !== d['serie'])
    o.push(`serie : la plus longue du systeme est ${serieDe(systeme).n}`);
  for (const k of SOURCES) {
    const s = x('source')[k];
    if (!(Array.isArray(s) && s.length === 2 && mot(s[0], 64) && mot(s[1], 36)))
      o.push(`source ${k} : entiere, puis courte`);
  }
  const signal = d['signal'];
  if (!(Array.isArray(signal) && signal.length === 2 && signal.every((s) => mot(s, 24))))
    o.push('signal : son nom, puis son ordre');
  if (!mot(d['poignee'], 40)) o.push('poignee : son nom');
  const pas = d['decouvre'];
  if (!(Array.isArray(pas) && pas.length > 1 && pas.every((p, i) => Array.isArray(p) && nombre(p[0]) && p[0] > (i ? Number(pas[i - 1][0]) : 0) && p[0] < 1 && mot(p[1], 160))))
    o.push('decouvre : un seuil de 0 a 1, puis ses mots, de plus en plus loin'); // prettier-ignore
  if (!mot(d['ouvert'], 160)) o.push('ouvert : ce que le cercle dit une fois ouvert');
  const questions = d['questions'];
  if (!(Array.isArray(questions) && questions.length === 3 && questions.every((q) => mot(q, 26))))
    o.push('questions : trois, 26 signes au plus');
  for (const k of MOTS) if (!mot(x('mots')[k])) o.push(`mot ${k} : 30 signes au plus`);
  if (!String(x('mots')['moins']).includes('{n}')) o.push('mot moins : la place du nombre, {n}');
  for (const [k, e] of Object.entries(x('etats'))) {
    if (!objet(e) || !parmi(JEUX, e['joue'])) o.push(`etat ${k} : joue inconnu`);
    else if (e['joue'] === 'recul' && !(parmi(TRADES, e['trade']) && nombre(e['coupe'])))
      o.push(`etat ${k} : son trade, et la reponse qui coupe`);
    else if (e['joue'] === 'plan' && !(objet(e['pas']) && Object.values(e['pas']).every((t) => parmi(TRADES, t))))
      o.push(`etat ${k} : un trade par pas`); // prettier-ignore
  }
  return o;
}
