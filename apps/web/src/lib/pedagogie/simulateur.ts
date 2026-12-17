/**
 * Risk simulator of module 1, cards 5 and 7.
 *
 * contrat : the member picks his own risk per trade; the screen plays N trades of an imaginary system and
 * shows the losing streaks and what doubling after a loss does. Percent of the account only, never money,
 * never a promise (REGLES §12); no number of Eliott's own risk rules lives here (AV-207).
 *
 * Pure functions, no I/O, deterministic for a given seed: the same seed replays the same wins and losses,
 * so the two sizing modes are compared on the very same sequence of trades.
 */

export type Dimensionnement = 'fixe' | 'double-apres-perte';

export interface ParametresSimulation {
  /** Share of winning trades of the imaginary system, strictly between 0 and 1. */
  tauxReussite: number;
  /** What a winning trade pays, in multiples of the risk taken (R). */
  gainEnR: number;
  /** Percent of the current account risked on a trade, chosen by the member. */
  risquePct: number;
  nombreTrades: number;
  dimensionnement: Dimensionnement;
  graine: number;
}

export interface Trajectoire {
  /** Account after each trade, 100 = the start; length nombreTrades + 1 (index 0 is the start). */
  capital: number[];
  /** true = winning trade; stops early when the account is wiped out. */
  issues: boolean[];
  plusLongueSerieDePertes: number;
  /** Deepest fall from a previous high, in percent of that high. */
  creuxMaxPct: number;
  /** The account went under SEUIL_RUINE percent of its start: nothing left to trade. */
  ruine: boolean;
}

/** Under this share of the start (percent) the account counts as wiped out. */
export const SEUIL_RUINE = 1;

/**
 * Bounds of the member's input; outside them the simulator refuses instead of clamping silently. 25: past about 16.7 %
 * the typical path of this system shrinks, so the dangerous zone stays reachable and visible; no zone is coloured.
 * Never a default: the field starts empty (REGLES §12 (d), AV-207).
 */
export const RISQUE_MIN = 0.1;
export const RISQUE_MAX = 25;
export const TRADES_MAX = 2000;

/**
 * The imaginary system, fixed and shown to the member: one trade in two wins, a win pays 1.2 times a loss (+0.10 R per
 * trade). The only setting that gives back the « 5, 6, even 8 in a row » of card 5: median longest streak 7, 8 or more
 * in 32 % of 200-trade paths. Not a system to follow, and the screen says so.
 */
export const SYSTEME_IMAGINAIRE = { tauxReussite: 0.5, gainEnR: 1.2, nombreTrades: 200 } as const;

/** mulberry32: small seeded generator, good enough for a teaching simulation, not for cryptography. */
export function generateur(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function validerParametres(p: ParametresSimulation): string[] {
  const erreurs: string[] = [];
  if (!(p.tauxReussite > 0 && p.tauxReussite < 1)) erreurs.push('tauxReussite');
  if (!(p.gainEnR > 0) || !Number.isFinite(p.gainEnR)) erreurs.push('gainEnR');
  if (!(p.risquePct >= RISQUE_MIN && p.risquePct <= RISQUE_MAX)) erreurs.push('risquePct');
  if (!Number.isInteger(p.nombreTrades) || p.nombreTrades < 1 || p.nombreTrades > TRADES_MAX)
    erreurs.push('nombreTrades');
  if (p.dimensionnement !== 'fixe' && p.dimensionnement !== 'double-apres-perte')
    erreurs.push('dimensionnement');
  if (!Number.isInteger(p.graine)) erreurs.push('graine');
  return erreurs;
}

/** The wins and losses of one seed, independent of the sizing: both modes replay this list. */
export function tirerIssues(tauxReussite: number, nombreTrades: number, graine: number): boolean[] {
  const alea = generateur(graine);
  return Array.from({ length: nombreTrades }, () => alea() < tauxReussite);
}

export function simuler(p: ParametresSimulation): Trajectoire {
  const erreurs = validerParametres(p);
  if (erreurs.length) throw new RangeError(`parametres invalides : ${erreurs.join(', ')}`);

  const tirage = tirerIssues(p.tauxReussite, p.nombreTrades, p.graine);
  const capital = [100];
  const issues: boolean[] = [];
  let pertesDeSuite = 0;
  let plusLongue = 0;
  let sommet = 100;
  let creuxMax = 0;
  let ruine = false;

  for (const gagne of tirage) {
    const avant = capital[capital.length - 1]!;
    // Doubling after a loss (martingale): the risk doubles with each loss in a row, back to the base after a win.
    const multiple = p.dimensionnement === 'double-apres-perte' ? 2 ** pertesDeSuite : 1;
    const risque = Math.min(avant, (avant * p.risquePct * multiple) / 100);
    const apres = gagne ? avant + risque * p.gainEnR : avant - risque;

    issues.push(gagne);
    capital.push(apres);
    pertesDeSuite = gagne ? 0 : pertesDeSuite + 1;
    plusLongue = Math.max(plusLongue, pertesDeSuite);
    sommet = Math.max(sommet, apres);
    creuxMax = Math.max(creuxMax, ((sommet - apres) / sommet) * 100);
    if (apres < SEUIL_RUINE) {
      ruine = true;
      break;
    }
  }
  return { capital, issues, plusLongueSerieDePertes: plusLongue, creuxMaxPct: creuxMax, ruine };
}

/** Average result of one trade in R: what the imaginary system earns or loses per trade, before sizing. */
export function esperanceEnR(tauxReussite: number, gainEnR: number): number {
  return tauxReussite * gainEnR - (1 - tauxReussite);
}

/**
 * Exact probability that n independent trades contain at least one run of k losses in a row, each trade
 * lost with probability q. Markov chain on the length of the current losing run (states 0..k-1, k absorbing).
 * Feeds the frequency sentence (« sur 100 parcours de ce système... »: paths of an imaginary system, never people),
 * never a random estimate.
 */
export function probaSerieAuMoins(n: number, q: number, k: number): number {
  if (!(q >= 0 && q <= 1) || !Number.isInteger(n) || !Number.isInteger(k) || n < 0 || k < 1) {
    throw new RangeError('probaSerieAuMoins : n, q ou k invalide');
  }
  if (k > n) return 0;
  let etat = new Array(k).fill(0);
  etat[0] = 1;
  let atteint = 0;
  for (let i = 0; i < n; i++) {
    const suivant = new Array(k).fill(0);
    for (let s = 0; s < k; s++) {
      const m = etat[s];
      if (!m) continue;
      suivant[0] += m * (1 - q);
      if (s + 1 === k) atteint += m * q;
      else suivant[s + 1] += m * q;
    }
    etat = suivant;
  }
  return atteint;
}

export interface ResumeTirages {
  /** Middle account at the end over the replays, 100 = the start: never the mean, which lucky paths inflate. */
  medianeFin: number;
  /** Middle of the deepest fall, in percent. */
  medianeCreux: number;
  /** Replays out of 100 that wiped the account out. */
  ruinesSur100: number;
  /** Replays out of 100 that went through a fall of 20 % or more, then of half or more, from a previous high. */
  baisse20Sur100: number;
  moitieSur100: number;
  /** Middle of the longest losing streak of each replay. */
  medianeSerie: number;
  /** The deepest fall of each replay, sorted: the dots of the quantile plot. */
  creux: number[];
  /** Replays (each one path of the imaginary system) and their seeds: replay i uses graine + i. */
  rejeux: number;
}

const mediane = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/**
 * The same settings replayed by `rejeux` people, each on his own trades (seeds graine .. graine + rejeux - 1).
 * Feeds the sentences « sur 100 parcours de ce système... » ; the mean is not returned on purpose (measured).
 */
export function resumerTirages(p: ParametresSimulation, rejeux: number): ResumeTirages {
  if (!Number.isInteger(rejeux) || rejeux < 1 || rejeux > 10000)
    throw new RangeError('rejeux hors de [1, 10000]');
  const fins: number[] = [];
  const creux: number[] = [];
  const series: number[] = [];
  let ruines = 0,
    b20 = 0,
    b50 = 0;
  for (let i = 0; i < rejeux; i++) {
    const t = simuler({ ...p, graine: p.graine + i });
    fins.push(t.capital[t.capital.length - 1]!);
    creux.push(t.creuxMaxPct);
    series.push(t.plusLongueSerieDePertes);
    if (t.ruine) ruines++;
    if (t.creuxMaxPct >= 20) b20++;
    if (t.creuxMaxPct >= 50) b50++;
  }
  const sur100 = (n: number) => (100 * n) / rejeux;
  return {
    medianeFin: mediane(fins),
    medianeCreux: mediane(creux),
    ruinesSur100: sur100(ruines),
    baisse20Sur100: sur100(b20),
    moitieSur100: sur100(b50),
    medianeSerie: mediane(series),
    creux: [...creux].sort((a, b) => a - b),
    rejeux,
  };
}

/**
 * The account (100 = the start) after `k` losses in a row at `risquePct` each, for the one engine Mon plan shares with the
 * simulator (REGLES §12 (d)). `composee`: each loss takes the risk of the account of the moment, 100 x (1 - r)^k;
 * `simple`: each loss takes the risk of the starting account, 100 - k x r, floored at 0.
 */
export function compteApresPertes(
  risquePct: number,
  k: number,
  base: 'composee' | 'simple',
): number {
  if (!(risquePct >= RISQUE_MIN && risquePct <= RISQUE_MAX))
    throw new RangeError('risquePct hors des bornes');
  if (!Number.isInteger(k) || k < 0 || k > TRADES_MAX) throw new RangeError('k invalide');
  if (base === 'composee') return 100 * (1 - risquePct / 100) ** k;
  if (base === 'simple') return Math.max(0, 100 - k * risquePct);
  throw new RangeError('base composee ou simple');
}

/** Trades needed after a fall of `pertePct` percent to get back to the start, at a constant gain per trade. */
export function remonterApres(pertePct: number): number {
  if (!(pertePct >= 0 && pertePct < 100)) throw new RangeError('pertePct hors de [0, 100)');
  return (100 / (100 - pertePct) - 1) * 100;
}
