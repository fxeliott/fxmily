import type { Donnees } from '../scene';

/** What the actor `remonter` needs, and everything that refuses it by name: a card whose data are false never loads (`JUGES`, scene.ts). */
const JEUX = ['monte', 'accuse', 'remonte', 'ecrit', 'tient', 'nomme', 'fiche', 'raconte', 'revient'] as const; // prettier-ignore
export type Jeu = (typeof JEUX)[number];
/** The four trades he names: the culprit outside, out too early, all as written, the stop moved away. */
const CAS = ['dehors', 'tot', 'suivi', 'eloigne'] as const;
export type Cas = (typeof CAS)[number];
export const VUES = ['ouvre', 'trade', 'recule', 'plan', 'tenir', 'long', 'tot', 'fiche'] as const;
export type Vue = (typeof VUES)[number];
/** A name on the stage: one line, or two, the second one quieter. */
const MOTS = ['achat', 'stop', 'arret', 'ou', 'risque', 'quand', 'entree', 'sortie', 'ecrite', 'eloigne', 'perdu', 'prevue', 'prevu', 'plus', 'sorti', 'suite', 'remonte', 'remonteCourt', 'rien', 'accuse'] as const; // prettier-ignore
export type Mot = (typeof MOTS)[number];

interface Bougie {
  readonly o: number;
  readonly h: number;
  readonly l: number;
  readonly c: number;
}
export interface DonneesRemonter {
  /** `bougies`: « open,high,low,close », one after the other ; `debut`: the rank of the first one. */
  readonly marche: { readonly debut: number; readonly bougies: string };
  readonly cas: {
    /** The candle whose close is the entry. */
    readonly bougie: number;
    readonly entree: number;
    readonly stop: number;
    /** Where he moves his stop. */
    readonly loin: number;
    readonly sortie: number;
    /** Just before the stop is met ; then the top of what comes back once it has been moved. */
    readonly presque: number;
    readonly rebond: number;
  };
  /** Another trade on the same market: in at the open of a candle, out at its close, before the written way out. */
  readonly tot: { readonly bougie: number; readonly sortie: number };
  readonly vues: Readonly<Record<Vue, readonly number[]>>;
  /** Where the prices come from: whole, then for a narrow screen. */
  readonly source: readonly [string, string];
  /** Whom he may accuse, and what the card answers. */
  readonly noms: readonly (readonly [string, string])[];
  /** The one of them who is him: his name stays lit. */
  readonly lui: number;
  readonly raisons: readonly string[];
  /** The handle ; then, for each side of the trade, what is said and what a screen reader says of the place. */
  readonly temps: {
    readonly nom: string;
    readonly avant: readonly [string, string];
    readonly pendant: readonly [string, string];
    readonly apres: readonly [string, string];
  };
  readonly mots: Readonly<Record<Mot, readonly string[]>>;
  readonly etats: Readonly<
    Record<string, { readonly joue: Jeu; readonly pas?: Readonly<Record<string, Cas>>; readonly accuse?: number }>
  >; // prettier-ignore
}

const SIGNES = 24;
const objet = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const nombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const parmi = (liste: readonly string[], v: unknown) => liste.some((x) => x === v);
const mot = (v: unknown, max = SIGNES) =>
  typeof v === 'string' && v.trim() !== '' && v.length <= max && !/<[a-z/!]/i.test(v);
export const bougiesDe = (texte: unknown): Bougie[] =>
  String(texte)
    .trim()
    .split(/\s+/)
    .map((b) => {
      const [o = NaN, h = NaN, l = NaN, c = NaN] = b.split(',').map(Number);
      return { o, h, l, c };
    });
/** The first candle, once the trade is open, that goes down to this price ; -1 when none does. */
export const rencontre = (B: readonly Bougie[], apres: number, prix: number) =>
  B.findIndex((b, i) => i > apres && b.l <= prix);

/**
 * What refuses the data of a card, by its name. The trade is judged on the candles themselves: the entry is a price the
 * market gave, each stop is really met, and in that order. A picture that would tell the story the prices do not is refused.
 */
export function fautesDeRemonter(d: Donnees): string[] {
  const o: string[] = [];
  const x = (k: string): Record<string, unknown> => (objet(d[k]) ? d[k] : {});
  const [m, t, tot] = [x('marche'), x('cas'), x('tot')];
  const B = bougiesDe(m['bougies']);
  const debut = Number(m['debut']);
  if (!nombre(m['debut']) || !B.every((b) => [b.o, b.h, b.l, b.c].every(nombre) && b.h >= Math.max(b.o, b.c) && b.l <= Math.min(b.o, b.c)))
    o.push('marche : des bougies « ouverture,haut,bas,cloture », le haut et le bas tiennent le corps'); // prettier-ignore
  const cles = ['bougie', 'entree', 'stop', 'loin', 'sortie', 'presque', 'rebond'];
  if (!cles.every((k) => nombre(t[k]))) o.push(`cas : ${cles.join(', ')}`);
  else {
    const [bougie, entree, stop, loin, sortie, presque, rebond] = cles.map((k) => t[k]) as [number, number, number, number, number, number, number]; // prettier-ignore
    if (!(loin < stop && stop < entree && entree < sortie))
      o.push('cas : le stop eloigne sous le stop, sous l entree, sous la sortie');
    if (B[bougie - debut]?.c !== entree) o.push('cas : l entree est la cloture de sa bougie');
    const [a, b] = [stop, loin].map((p) => rencontre(B, bougie - debut, p) + debut) as [number, number]; // prettier-ignore
    if (a < debut || b < debut) o.push('cas : un stop que le prix ne touche jamais');
    else if (!(presque > bougie + 1 && presque < instant(B, debut, a, stop)))
      o.push('cas : presque, apres l entree et avant le stop');
    else if (!(rebond > a && rebond < instant(B, debut, b, loin) && prixA(B, debut, rebond) > stop))
      o.push('cas : rebond, entre les deux stops et au-dessus du premier');
  }
  const la = B[Number(tot['bougie']) - debut];
  if (!la || !nombre(tot['sortie']) || !(la.o < la.c && la.c < tot['sortie']))
    o.push('tot : une bougie qui monte, fermee sous la sortie ecrite');
  for (const k of VUES) {
    const v = x('vues')[k];
    if (!(Array.isArray(v) && v.length === 4 && v.every(nombre) && v[0]! < v[1]! && v[2]! < v[3]!))
      o.push(`vue ${k} : de, a, bas, haut`);
  }
  const noms = Array.isArray(d['noms']) ? (d['noms'] as unknown[]) : [];
  if (noms.length !== 6 || !noms.every((n) => Array.isArray(n) && mot(n[0]) && mot(n[1], 240)))
    o.push('noms : six, chacun sa reponse');
  if (!(nombre(d['lui']) && noms[d['lui']])) o.push('lui : le rang d un nom');
  const raisons = d['raisons'];
  if (!(Array.isArray(raisons) && raisons.length > 1 && raisons.every((r) => mot(r))))
    o.push(`raisons : ${SIGNES} signes au plus`);
  const source = d['source'];
  if (!(Array.isArray(source) && source.length === 2 && mot(source[0], 60) && mot(source[1], 32)))
    o.push('source : entiere, puis courte');
  const temps = x('temps');
  if (!mot(temps['nom'], 40) || !['avant', 'pendant', 'apres'].every((k) => Array.isArray(temps[k]) && (temps[k] as unknown[]).length === 2 && (temps[k] as unknown[]).every((v) => mot(v, 240))))
    o.push('temps : nom, avant, pendant, apres'); // prettier-ignore
  for (const k of MOTS) {
    const v = x('mots')[k];
    if (!(Array.isArray(v) && [1, 2].includes(v.length) && v.every((n) => mot(n, 26))))
      o.push(`mot ${k} : une ligne ou deux`);
  }
  for (const [k, e] of Object.entries(x('etats'))) {
    if (!objet(e) || !parmi(JEUX, e['joue'])) o.push(`etat ${k} : joue inconnu`);
    else if (e['joue'] === 'nomme' && !(objet(e['pas']) && Object.values(e['pas']).every((c) => parmi(CAS, c)) && nombre(e['accuse']) && noms[e['accuse']]))
      o.push(`etat ${k} : un cas connu par pas, et le nom accuse`); // prettier-ignore
  }
  return o;
}

export const borne = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
/** What the market shows of a candle a fraction `f` after it opened: one end, then the other, then its close. */
export function vu(b: Bougie, f: number): Bougie {
  if (f >= 1) return b;
  const p = b.c >= b.o ? [b.o, b.l, b.h, b.c] : [b.o, b.h, b.l, b.c];
  const pas = [1, 2, 3].map((k) => Math.abs(p[k]! - p[k - 1]!));
  let reste = f * pas.reduce((a, v) => a + v, 0);
  let [h, l, c] = [b.o, b.o, b.o];
  for (let k = 0; k < 3 && reste > 0; k++) {
    c = p[k]! + (p[k + 1]! - p[k]!) * (pas[k] ? borne(reste / pas[k]!) : 1);
    [h, l] = [Math.max(h, c), Math.min(l, c)];
    reste -= pas[k]!;
  }
  return { o: b.o, h, l, c };
}
/** The very instant, inside its candle, when the price meets a level. */
export function instant(B: readonly Bougie[], debut: number, rang: number, prix: number): number {
  for (let f = 0; f < 1; f += 0.002) if (vu(B[rang - debut]!, f).l <= prix) return rang + f;
  return rang + 1;
}
export function prixA(B: readonly Bougie[], debut: number, t: number): number {
  const i = Math.floor(t - 1e-6);
  const b = B[i - debut] ?? B[0]!;
  return vu(b, borne(t - i)).c;
}
