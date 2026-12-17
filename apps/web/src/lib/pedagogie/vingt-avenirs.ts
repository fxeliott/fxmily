import 'server-only';

/**
 * « Un passé, vingt avenirs »: the training chart of module 1, card 7.
 * A CONSTRUCTED chart, the same for every member (fixed seeds), never market data (no Binance, Dukascopy or HistData
 * in a
 * paid product): its screen says so. Server side only: the future of the chart never reaches the page before the member's gesture
 * ; the reads hand it over one candle at a time, then the twenty futures once the shown one is over.
 *
 * The past follows his method: buyers push from an origin, the price comes back to it in a structured
 * pull-back, then one candle engages ; the decision is taken there, with a plan written before (zone, entry, stop, objective). The
 * shown future ends on the stop: a good plan that loses (Baron and Hershey 1988). The twenty futures start from the same entry and
 * walk without drift (the construction never favours the plan), each until it touches the stop or the objective.
 * Every price is at the 4 decimals the chart shows ; candles fall on weekdays only (#8).
 */
export type Bougie = {
  readonly time: number;
  readonly open: number;
  readonly high: number;
  readonly low: number;
  readonly close: number;
};
export type Issue = 'objectif' | 'stop';
export type Avenir = {
  readonly issue: Issue;
  readonly points: readonly { time: number; value: number }[];
};

/** The plan, written before the entry: the zone (its top named, its bottom a line without a word), entry, stop, objective. */
export const PLAN = Object.freeze({
  zone: 1.084,
  zoneBas: 1.0815,
  entree: 1.0864,
  stop: 1.0803,
  objectif: 1.0948,
});
/** Four-hour candles, Monday 00:00 to Friday 20:00 UTC (30 a week), from Monday 5 January 2026: a fictive date, the chart is built. */
const PAS = 4 * 3600;
const LUNDI = 1767571200;
const PAR_SEMAINE = 30;
/** The time of the candle of rank `rang` (from 0): weekdays only, the weekend skipped as the currency market closes. */
export const heureDe = (rang: number): number =>
  LUNDI + Math.floor(rang / PAR_SEMAINE) * 7 * 86400 + (rang % PAR_SEMAINE) * PAS;

/** The closes of the past, written by hand from his method (origin, push, structured pull-back, engaging candle). */
const CHEMIN: readonly number[] = [
  1.0832, 1.0826, 1.0834, 1.0821, 1.0829, 1.0818, 1.0825, 1.0846, 1.0868, 1.0861, 1.0889, 1.0912,
  1.0905, 1.0931, 1.0948, 1.0936, 1.0941, 1.0922, 1.0928, 1.0907, 1.0913, 1.0889, 1.0894, 1.0866,
  1.0871, 1.0846, 1.0838, 1.0864,
];
/** The ranks of the origin of the buyers, inside the zone. */
export const ORIGINE = 7;
export const NOMBRE_AVENIRS = 20;
/** A future runs to its first level ; this bound only stops a walk that would never reach one (none does, by the test). */
const BORNE = 400;
/** The step of the neutral walk: uniform, at most 0.00175 (17.5 pips) either way, its mean zero (no drift). */
const AMPLITUDE = 0.0035;

/** mulberry32: a small seeded generator, the same numbers for the same seed on every machine. */
export function graine(depart: number): () => number {
  let a = depart | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The price the chart shows: 4 decimals. */
const arrondi = (p: number) => Math.round(p * 1e4) / 1e4;

/** One step of the neutral walk, its mean zero (the construction never favours the plan). */
export const pasNeutre = (h: () => number): number => (h() - 0.5) * AMPLITUDE;

/**
 * Candles through the given closes, from an opening price, their wicks drawn from the seed, from the rank `rang`. For
 * the shown future, no wick but the last candle's touches a level: the test proves it on these very candles (a bound
 * here never acted for seed 77 and was removed).
 */
function bougies(
  fermetures: readonly number[],
  hasard: () => number,
  ouverture: number,
  rang: number,
): Bougie[] {
  const out: Bougie[] = [];
  let o = ouverture;
  fermetures.forEach((c, i) => {
    const corps = Math.abs(c - o);
    const meche = corps * (0.25 + hasard() * 0.6) + 0.0003;
    const high = arrondi(Math.max(o, c) + meche * hasard());
    const low = arrondi(Math.min(o, c) - meche * hasard());
    out.push({ time: heureDe(rang + i), open: arrondi(o), close: arrondi(c), high, low });
    o = c;
  });
  return out;
}

/** The past, up to the engaging candle (the point of decision): nothing after it. */
export function passe(): Bougie[] {
  return bougies(CHEMIN, graine(11), 1.0828, 0);
}

/** One future from the entry: a neutral walk, judged at each step on the price shown, until the first level touched. */
function trajet(n: number): number[] {
  const h = graine(1000 + n);
  const out: number[] = [];
  let p: number = PLAN.entree;
  for (let i = 0; i < BORNE; i += 1) {
    p = arrondi(p + pasNeutre(h));
    if (p <= PLAN.stop || p >= PLAN.objectif) {
      // The last point on its level exactly: a future is bounded by the level it touches.
      out.push(p <= PLAN.stop ? PLAN.stop : PLAN.objectif);
      break;
    }
    out.push(p);
  }
  return out;
}
const issueDe = (t: readonly number[]): Issue | null => {
  const fin = t[t.length - 1]!;
  return fin <= PLAN.stop ? 'stop' : fin >= PLAN.objectif ? 'objectif' : null;
};

/** The twenty futures of the same past, each to its level, as lines from the entry. */
export function vingtAvenirs(): Avenir[] {
  const depart = CHEMIN.length - 1;
  return Array.from({ length: NOMBRE_AVENIRS }, (_, n) => {
    const t = trajet(n);
    const issue = issueDe(t);
    if (issue === null) throw new Error('vingt-avenirs: a future reached no level');
    return {
      issue,
      points: [
        { time: heureDe(depart), value: PLAN.entree },
        ...t.map((v, i) => ({ time: heureDe(depart + 1 + i), value: v })),
      ],
    };
  });
}

/**
 * The closes of the future the member replays, written by hand: the price goes his way first, toward the objective without
 * reaching it, then turns and ends on the stop. Nine candles, one per gesture (a drawn walk took 89: no one presses a button 89
 * times, measured on the seeds of this file).
 */
const CHEMIN_FUTUR: readonly number[] = [
  1.0879, 1.0891, 1.0884, 1.0869, 1.0852, 1.0838, 1.0826, 1.0812, 1.0801,
];

/** The future the member replays, candle by candle: a good plan that loses. */
export function avenirMontre(): Bougie[] {
  return bougies(CHEMIN_FUTUR, graine(77), PLAN.entree, CHEMIN.length);
}
