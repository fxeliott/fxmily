/**
 * The one candle of cards 1 and 5: its direction, its wick, its body. Solid, soft corners, lit from above. Pure: the price
 * rises when `y` falls.
 */
export interface Bougie {
  readonly x: number;
  readonly ouvre: number;
  readonly ferme: number;
  readonly haut: number;
  readonly bas: number;
}

const n = (v: number) => String(Math.round(v * 100) / 100);

/** A candle rises or falls by its close against its open, never by its neighbours. */
export const sens = (b: Bougie) => (b.ferme < b.ouvre ? ('hausse' as const) : ('baisse' as const));

/** Its wick never goes through its body. */
export const mecheDe = (b: Bougie) =>
  `M${n(b.x)} ${n(b.haut)}V${n(Math.min(b.ouvre, b.ferme))}` +
  `M${n(b.x)} ${n(Math.max(b.ouvre, b.ferme))}V${n(b.bas)}`;

/** The field a candle is drawn in: its own units, the price going up when `y` falls ; `demi`, half a body. */
export interface Champ {
  readonly largeur: number;
  readonly hauteur: number;
  readonly demi: number;
}
const partDe = (v: number, total: number) => `${n((v / total) * 100)}%`;

/**
 * Where a candle stands, in shares of its field: its wick, then its body, as the attributes of a line and of a box. A
 * share keeps its place at every stretch of the field while its corners and its strokes keep theirs.
 */
export function placeDe(b: Bougie, { largeur, hauteur, demi }: Champ) {
  const x = partDe(b.x, largeur);
  return {
    meche: { x1: x, x2: x, y1: partDe(b.haut, hauteur), y2: partDe(b.bas, hauteur) },
    corps: {
      x: partDe(b.x - demi, largeur),
      y: partDe(Math.min(b.ouvre, b.ferme), hauteur),
      width: partDe(demi * 2, largeur),
      height: partDe(Math.abs(b.ferme - b.ouvre), hauteur),
    },
  };
}

/** The top of a body down to this share of it, its corners soft ; the whole body at 1. In the units of its field. */
export function corpsRond(b: Bougie, demi: number, part = 1): string {
  const haut = Math.min(b.ouvre, b.ferme);
  const h = Math.abs(b.ferme - b.ouvre);
  const r = Math.min((demi * 2) / 3, h / 2);
  const [l, d, bas] = [b.x - demi, b.x + demi, haut + h * part];
  const tete = `M${n(l)} ${n(haut + r)}Q${n(l)} ${n(haut)} ${n(l + r)} ${n(haut)}H${n(d - r)}Q${n(d)} ${n(haut)} ${n(d)} ${n(haut + r)}`;
  return part < 1
    ? `${tete}V${n(Math.max(bas, haut + r))}H${n(l)}Z`
    : `${tete}V${n(bas - r)}Q${n(d)} ${n(bas)} ${n(d - r)} ${n(bas)}H${n(l + r)}Q${n(l)} ${n(bas)} ${n(l)} ${n(bas - r)}Z`;
}
/** The light on a body comes from above, in steps too small to be seen: the share of the body each goes down to. */
export const REFLETS = [0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2] as const;
