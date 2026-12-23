import type { Bougie, Champ } from './b-carte5-bougie';

/**
 * One candle being made (module 2, its first card): on the left the price walks for one hour, on the right the candle it
 * leaves. The candle keeps four prices of the whole walk: its open, its lowest, its highest, its close. In shares of one
 * field, the price rising when `y` falls ; both halves share it, so a price of the walk and its place on the candle are at
 * the same height.
 */
export const CHAMP: Champ = { largeur: 100, hauteur: 100, demi: 15 };
/** Where the candle stands, in its own half. */
export const X = 22;

/** The four prices and the share of the hour they come at. A candle that rises, with a wick on each side. */
export const PRIX = {
  ouverture: { t: 0, y: 58 },
  bas: { t: 0.27, y: 86 },
  haut: { t: 0.66, y: 12 },
  cloture: { t: 1, y: 30 },
} as const;
export type Prix = keyof typeof PRIX;
/** In the order of the hour, which is the order of the lines of the block. */
export const ORDRE: readonly Prix[] = ['ouverture', 'bas', 'haut', 'cloture'];

const MINUTES = 60;
const ANCRES = ORDRE.map((k) => PRIX[k]);
/** Between two of the four prices the walk hesitates, and never goes past either. */
function hesite(t: number): number {
  const i = Math.max(
    1,
    ANCRES.findIndex((a) => t <= a.t),
  );
  const [de, a] = [ANCRES[i - 1]!, ANCRES[i]!];
  const s = (t - de.t) / (a.t - de.t);
  const doux = (1 - Math.cos(Math.PI * s)) / 2;
  const y = de.y + (a.y - de.y) * doux + Math.sin(Math.PI * s) ** 2 * Math.sin(s * 17) * 3.5;
  return Math.max(Math.min(de.y, a.y), Math.min(Math.max(de.y, a.y), y));
}
/** The walk, minute by minute, each of the four prices on its own point. */
const T = [
  ...new Set([
    ...Array.from({ length: MINUTES + 1 }, (_, m) => m / MINUTES),
    ...ANCRES.map((a) => a.t),
  ]),
].sort((a, b) => a - b);
export const MARCHE: readonly (readonly [number, number])[] = T.map((t) => [
  t,
  ANCRES.find((a) => a.t === t)?.y ?? hesite(t),
]);

const borne = (t: number) => Math.max(0, Math.min(1, t));
/** The price at this share of the hour. */
export function prixA(part: number): number {
  const t = borne(part);
  const i = Math.max(
    1,
    MARCHE.findIndex(([u]) => t <= u),
  );
  const [[t0, y0], [t1, y1]] = [MARCHE[i - 1]!, MARCHE[i]!];
  return y0 + ((y1 - y0) * (t - t0)) / (t1 - t0);
}
/** The walk already made at this share of the hour, up to the price of now. */
const faits = (part: number): readonly (readonly [number, number])[] => {
  const t = borne(part);
  return [...MARCHE.filter(([u]) => u < t), [t, prixA(t)]];
};
/** The candle as it stands at this share of the hour: it opens, then its body and its wicks follow the price. */
export function bougieA(part: number): Bougie {
  const ys = faits(part).map(([, y]) => y);
  return {
    x: X,
    ouvre: PRIX.ouverture.y,
    ferme: ys[ys.length - 1]!,
    haut: Math.min(PRIX.ouverture.y, ...ys),
    bas: Math.max(PRIX.ouverture.y, ...ys),
  };
}

const n = (v: number) => Number(v.toFixed(2)).toString();
/** The line of the walk, across its whole half. */
export const trace = (part: number) =>
  faits(part)
    .map(([t, y], i) => `${i ? 'L' : 'M'}${n(t * 100)} ${n(y)}`)
    .join('');

/** A price is known once the hour has reached it ; the close, only at the very end. */
export const connu = (prix: Prix, part: number) => borne(part) >= PRIX[prix].t - 1e-6;
