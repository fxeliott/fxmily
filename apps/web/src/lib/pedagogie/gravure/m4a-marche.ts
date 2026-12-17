/**
 * What the drawings of modules 2 to 5 count with ; and the market of those of module 4: candles told leg by leg, and what the market looks like while the hand is
 * on it. Pure and deterministic, in the units of a field (the price rises when `y` falls): the same drawing on the server,
 * in the browser and on paper.
 */
import { REFLETS, sens, type Bougie } from './b-carte5-bougie';

export const serre = (v: number) => Math.max(0, Math.min(1, v));
/** A move that starts and ends softly. */
export const doux = (v: number) => {
  const s = serre(v);
  return s * s * (3 - 2 * s);
};

/** The length of each wick, in shares of the longest one: never two alike side by side. */
const PARTS = [0.55, 1, 0.3, 0.75, 0.45, 0.9, 0.2, 0.65] as const;
const partDe = (rang: number) => PARTS[rang % PARTS.length]!;

/**
 * The candles of a market, each leg given by its closes. A wick never leaves the prices of its leg: where a leg ends is a
 * price one can measure, never a wick to argue about.
 */
export function marche(
  depart: number,
  jambes: readonly (readonly number[])[],
  { pas, meche }: { readonly pas: number; readonly meche: number },
): Bougie[] {
  const bougies: Bougie[] = [];
  let ouvre = depart;
  for (const jambe of jambes) {
    const fin = jambe[jambe.length - 1] ?? ouvre;
    const haut = Math.min(ouvre, fin);
    const bas = Math.max(ouvre, fin);
    for (const ferme of jambe) {
      const rang = bougies.length;
      bougies.push({
        x: pas * (rang + 0.5),
        ouvre,
        ferme,
        haut: Math.max(haut, Math.min(ouvre, ferme) - meche * partDe(rang)),
        bas: Math.min(bas, Math.max(ouvre, ferme) + meche * partDe(rang + 3)),
      });
      ouvre = ferme;
    }
  }
  return bougies;
}

/** How much of this candle is made when this share of the market has gone by, from 0 to 1. */
export const faite = (bougies: readonly Bougie[], rang: number, t: number) =>
  serre(serre(t) * bougies.length - rang);

/** A candle being made: it leaves from its open, its wicks with it. */
export function bougieA(b: Bougie, part: number): Bougie {
  const vers = (y: number) => b.ouvre + (y - b.ouvre) * part;
  return { x: b.x, ouvre: b.ouvre, ferme: vers(b.ferme), haut: vers(b.haut), bas: vers(b.bas) };
}

/** A candle as it is drawn: where it has no wick, none shows past its body. */
export function sansBout(b: Bougie): Bougie {
  const haut = Math.min(b.ouvre, b.ferme);
  const bas = Math.max(b.ouvre, b.ferme);
  const rentre = (bas - haut) * 0.4;
  return {
    ...b,
    haut: b.haut < haut ? b.haut : haut + rentre,
    bas: b.bas > bas ? b.bas : bas - rentre,
  };
}

/** The price when this share of the market has gone by. */
export function prixA(bougies: readonly Bougie[], t: number): number {
  const rang = Math.min(bougies.length - 1, Math.floor(serre(t) * bougies.length));
  const b = bougies[rang];
  return b ? bougieA(b, faite(bougies, rang, t)).ferme : 0;
}

/** A part of a whole, as a sheet reads it. */
export const enPart = (v: number, total: number) => `${((v / total) * 100).toFixed(2)}%`;

const n = (v: number) => String(Math.round(v * 100) / 100);
/** A body, down to this share of it. Its field is stretched: its corners are round on the screen, not in its units. */
function corpsEtire(b: Bougie, { demi, rx, ry }: Forme, part = 1): string {
  const haut = Math.min(b.ouvre, b.ferme);
  const h = Math.abs(b.ferme - b.ouvre);
  const r = Math.min(ry, h / 2);
  const [l, d, bas] = [b.x - demi, b.x + demi, haut + Math.max(h * part, r)];
  const tete = `M${n(l)} ${n(haut + r)}Q${n(l)} ${n(haut)} ${n(l + rx)} ${n(haut)}H${n(d - rx)}Q${n(d)} ${n(haut)} ${n(d)} ${n(haut + r)}`;
  return part < 1
    ? `${tete}V${n(bas)}H${n(l)}Z`
    : `${tete}V${n(bas - r)}Q${n(d)} ${n(bas)} ${n(d - rx)} ${n(bas)}H${n(l + rx)}Q${n(l)} ${n(bas)} ${n(l)} ${n(bas - r)}Z`;
}
/** A wick shows past its body, or is not drawn. */
const mecheEtiree = (b: Bougie) => {
  const [haut, bas] = [Math.min(b.ouvre, b.ferme), Math.max(b.ouvre, b.ferme)];
  return (
    (b.haut < haut ? `M${n(b.x)} ${n(b.haut)}V${n(haut)}` : '') +
    (b.bas > bas ? `M${n(b.x)} ${n(bas)}V${n(b.bas)}` : '')
  );
};
/** Half a body, then its corner across and down, in the units of its field. */
export interface Forme {
  readonly demi: number;
  readonly rx: number;
  readonly ry: number;
}
/**
 * A market of a stretched field in a few strokes, by direction: its wicks, its bodies, the light on them. A step of the hand
 * restyles these, never two hundred pieces of candles.
 */
export function traitsEtires(bougies: readonly Bougie[], forme: Forme) {
  const traits = (siennes: readonly Bougie[]) => [
    { part: 'meche', d: siennes.map(mecheEtiree).join('') },
    { part: 'corps', d: siennes.map((b) => corpsEtire(b, forme)).join('') },
    ...REFLETS.map((r) => ({
      part: 'reflet',
      d: siennes.map((b) => corpsEtire(b, forme, r)).join(''),
    })),
  ];
  return {
    hausse: traits(bougies.filter((b) => sens(b) === 'hausse')),
    baisse: traits(bougies.filter((b) => sens(b) === 'baisse')),
  };
}
