/**
 * The RSI of module 2 (the card « le RSI, surachat et survente »), drawn under its price on the same axis of time. The
 * RSI is never a drawn curve: it is COMPUTED on the closes of the drawing, length 14, with the smoothed average of
 * Wilder (the `rma` of TradingView): the first average gain and loss are the plain means of the first 14 changes, then
 * each new average keeps 13/14 of the previous one. Before its 15th close the RSI does not exist, as on TradingView.
 *
 * Two fictitious markets, no pair named. « Surachat »: a solid rise where the RSI stays above 70 while the price goes on
 * climbing (the trap of the card). « Divergence »: the price makes a low under the previous one, the RSI a higher low.
 */
export const LONGUEUR = 14;
export const SURACHAT = 70;
export const SURVENTE = 30;

/** The RSI of each close, null before it exists. A market without any change sits at 50. */
export function rsi(closes: readonly number[], longueur = LONGUEUR): (number | null)[] {
  const out: (number | null)[] = closes.map(() => null);
  if (!(longueur >= 1) || closes.length <= longueur) return out;
  const valeur = (gain: number, perte: number) =>
    perte === 0 ? (gain === 0 ? 50 : 100) : 100 - 100 / (1 + gain / perte);
  let [gain, perte] = [0, 0];
  for (let i = 1; i <= longueur; i++) {
    const d = closes[i]! - closes[i - 1]!;
    if (d > 0) gain += d;
    else perte -= d;
  }
  gain /= longueur;
  perte /= longueur;
  out[longueur] = valeur(gain, perte);
  for (let i = longueur + 1; i < closes.length; i++) {
    const d = closes[i]! - closes[i - 1]!;
    gain = (gain * (longueur - 1) + Math.max(d, 0)) / longueur;
    perte = (perte * (longueur - 1) + Math.max(-d, 0)) / longueur;
    out[i] = valeur(gain, perte);
  }
  return out;
}

/** Closes from a start and the change of each candle, rounded to the cent so that a sum never drifts. */
export const serie = (depart: number, pas: readonly number[]): number[] =>
  pas.reduce<number[]>((a, d) => [...a, Number((a[a.length - 1]! + d).toFixed(2))], [depart]);

export type Vue = 'surachat' | 'divergence';
export const VUES: readonly Vue[] = ['surachat', 'divergence'];

/* Fourteen quiet candles first, so that the RSI is born on a calm market ; then the story of each view. */
const CALME = [0.4, -0.3, 0.2, -0.4, 0.3, -0.2, 0.1, -0.3, 0.4, -0.2, 0.3, -0.4, 0.2, -0.1];
const CALME_BAS = [0.3, -0.2, 0.2, -0.4, 0.1, -0.3, 0.3, -0.2, -0.1, 0.2, -0.3, -0.2, 0.1, -0.4];

export const PRIX: Readonly<Record<Vue, readonly number[]>> = {
  surachat: serie(100, [
    ...CALME,
    0.6,
    0.8,
    -0.2,
    1.0,
    0.7,
    -0.1,
    1.2,
    0.9,
    -0.4,
    1.1,
    0.8,
    -0.4,
    1.0,
    1.2,
    -0.6,
    0.9,
    1.1,
    -0.5,
    1.0,
    0.8,
    -0.4,
    1.2,
    0.7,
    -0.3,
    0.9,
    1.0,
  ]),
  divergence: serie(100, [
    ...CALME_BAS,
    // A fast fall to the first low, a rebound, a slow slide to a lower low, then the rise.
    -1.0,
    -1.3,
    -0.8,
    -1.4,
    -1.1,
    -1.5,
    1.3,
    1.1,
    0.6,
    0.9,
    -0.3,
    0.4,
    -0.9,
    0.3,
    -1.0,
    0.2,
    -1.1,
    0.4,
    -1.0,
    0.2,
    -1.2,
    -0.7,
    1.2,
    0.9,
    1.4,
    0.7,
    1.1,
  ]),
};

/** The two lows of « Divergence », by their candle: the price lower at the second, the RSI higher (the tests prove it). */
export const CREUX: readonly [number, number] = [20, 36];

/** The longest run of candles whose RSI is above `seuil`: its first and last candle, null when there is none. */
export function auDessus(valeurs: readonly (number | null)[], seuil: number) {
  let meilleur: { debut: number; fin: number } | null = null;
  let debut = -1;
  valeurs.forEach((v, i) => {
    if (v !== null && v > seuil) {
      if (debut < 0) debut = i;
      if (!meilleur || i - debut > meilleur.fin - meilleur.debut) meilleur = { debut, fin: i };
    } else debut = -1;
  });
  return meilleur as { debut: number; fin: number } | null;
}

/** The share of the width the drawing keeps empty on the left, and where the time ends (the scale of 70 and 30 is right). */
export const GAUCHE = 2;
export const DROITE = 88;
/**
 * The two panes, in % of the height: the word « Prix » on the top edge, the price under it ; the name of the RSI at
 * `RSI_LIBELLE`, then the RSI (100 at its top, 0 at its bottom). No word is ever laid on a line.
 */
export const PRIX_HAUT = 10;
export const PRIX_BAS = 52;
export const RSI_LIBELLE = 55;
export const RSI_HAUT = 64;
export const RSI_BAS = 96;

const arrondi = (v: number) => Number(v.toFixed(3));

/** Where candle `i` of `n` sits, in % of the width. */
export const xDe = (i: number, n: number): number =>
  arrondi(GAUCHE + ((DROITE - GAUCHE) * i) / Math.max(1, n - 1));

/** Where a price sits in its pane, between the lowest and the highest close of its view, with a little room. */
export function yPrix(v: number, prix: readonly number[]): number {
  const bas = Math.min(...prix);
  const haut = Math.max(...prix);
  const marge = (haut - bas) * 0.08 || 1;
  const part = (haut + marge - v) / (haut - bas + 2 * marge);
  return arrondi(PRIX_HAUT + (PRIX_BAS - PRIX_HAUT) * part);
}

/** Where an RSI value sits in its pane: 100 at its top, 0 at its bottom. */
export const yRsi = (v: number): number =>
  arrondi(RSI_HAUT + ((RSI_BAS - RSI_HAUT) * (100 - Math.max(0, Math.min(100, v)))) / 100);

/** A drawn line through these points, in the % of the drawing ; the points that do not exist are skipped. */
export function trace(points: readonly ([number, number] | null)[]): string {
  return points
    .filter((p): p is [number, number] => p !== null)
    .map(([x, y], n) => `${n ? 'L' : 'M'}${x} ${y}`)
    .join('');
}

/** Everything one view draws: its closes, their RSI, the two lines, and what it marks. */
export function dessinDe(vue: Vue) {
  const prix = PRIX[vue];
  const valeurs = rsi(prix);
  const n = prix.length;
  return {
    prix,
    valeurs,
    lignePrix: trace(prix.map((v, i) => [xDe(i, n), yPrix(v, prix)])),
    ligneRsi: trace(valeurs.map((v, i) => (v === null ? null : [xDe(i, n), yRsi(v)]))),
    suite: vue === 'surachat' ? auDessus(valeurs, SURACHAT) : null,
    creux:
      vue === 'divergence'
        ? CREUX.map((i) => ({
            x: xDe(i, n),
            yPrix: yPrix(prix[i]!, prix),
            yRsi: yRsi(valeurs[i] ?? 50),
            rsi: valeurs[i] ?? 50,
          }))
        : null,
  };
}
