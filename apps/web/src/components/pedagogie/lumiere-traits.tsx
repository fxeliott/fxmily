/**
 * The light of the small drawings of the entry and of the modules: full candles lit from above, fades, soft halos and a
 * glow. No colour is written here: every piece paints with the colour of its place (`currentColor`), set by the sheet.
 */

/** A candle in the units of its drawing, y downward: [centre, open, close, high, low]. */
export type Chandelle = readonly [
  x: number,
  ouverture: number,
  cloture: number,
  haut: number,
  bas: number,
];
type Sens = 'hausse' | 'baisse';
const SENS: readonly Sens[] = ['hausse', 'baisse'];

/** y goes down: a close under its open is a fall. */
export const sensDe = ([, ouverture, cloture]: Chandelle): Sens =>
  cloture < ouverture ? 'hausse' : 'baisse';

/** The corner of a body: soft, never a pill. */
export const rayonDe = (corps: number) => Math.min(4, corps / 3);

const nombre = (v: number) => Number(v.toFixed(2));
/** A paint of the drawing itself, by its name: never a colour. */
export const peint = (id: string) => ({ fill: `url(#${id})` });
export const trace = (id: string) => ({ stroke: `url(#${id})` });

/** One body as a path, for the glow. */
function corpsEn([x, ouverture, cloture]: Chandelle, corps: number): string {
  const haut = Math.min(ouverture, cloture);
  const r = rayonDe(corps);
  const h = Math.max(Math.abs(cloture - ouverture), 2 * r);
  const l = corps - 2 * r;
  return `M${nombre(x - corps / 2 + r)} ${nombre(haut)}h${nombre(l)}a${nombre(r)} ${nombre(r)} 0 0 1 ${nombre(r)} ${nombre(r)}v${nombre(h - 2 * r)}a${nombre(r)} ${nombre(r)} 0 0 1 ${nombre(-r)} ${nombre(r)}h${nombre(-l)}a${nombre(r)} ${nombre(r)} 0 0 1 ${nombre(-r)} ${nombre(-r)}v${nombre(2 * r - h)}a${nombre(r)} ${nombre(r)} 0 0 1 ${nombre(r)} ${nombre(-r)}z`;
}

/**
 * The candles of a market: full in both directions, their corners soft, a round wick, each body lighter at its top, and
 * a soft glow of its own colour under it. The body comes first in its group: its halo of the card lies under the wicks.
 */
export function Chandelles({
  id,
  bougies,
  corps,
}: {
  id: string;
  bougies: readonly Chandelle[];
  corps: number;
}) {
  return (
    <>
      <defs>
        {SENS.map((s) => (
          <linearGradient key={s} id={`${id}-${s}`} data-bougie={s} x1="0" y1="0" x2="0" y2="1">
            <stop className="fx-trait-jour" offset="0" />
            <stop className="fx-trait-teinte" offset="1" />
          </linearGradient>
        ))}
      </defs>
      {SENS.map((s) => (
        <path
          key={s}
          className="fx-trait-lueur"
          data-bougie={s}
          filter={`url(#${id}-flou)`}
          d={bougies
            .filter((b) => sensDe(b) === s)
            .map((b) => corpsEn(b, corps))
            .join('')}
        />
      ))}
      {bougies.map((b) => {
        const [x, ouverture, cloture, haut, bas] = b;
        const dessus = Math.min(ouverture, cloture);
        const dessous = Math.max(ouverture, cloture);
        const sens = sensDe(b);
        return (
          <g key={x} data-bougie={sens} data-plein="">
            <rect
              data-corps="plein"
              data-plein=""
              x={nombre(x - corps / 2)}
              y={dessus}
              width={corps}
              height={nombre(Math.max(1, dessous - dessus))}
              rx={nombre(rayonDe(corps))}
              style={peint(`${id}-${sens}`)}
            />
            {haut < dessus ? <line data-meche="" x1={x} y1={haut} x2={x} y2={dessus} /> : null}
            {bas > dessous ? <line data-meche="" x1={x} y1={dessous} x2={x} y2={bas} /> : null}
          </g>
        );
      })}
    </>
  );
}

/** A fade between two points of the drawing, one opacity per stop: [place from 0 to 1, opacity]. */
export function Fondu({
  id,
  de,
  a,
  arrets,
  bleu = false,
  surface = false,
}: {
  id: string;
  de: readonly [number, number];
  a: readonly [number, number];
  arrets: readonly (readonly [number, number])[];
  bleu?: boolean;
  /** The ground of a card, for a drawing that has none under it. */
  surface?: boolean;
}) {
  return (
    <linearGradient
      id={id}
      gradientUnits="userSpaceOnUse"
      x1={nombre(de[0])}
      y1={nombre(de[1])}
      x2={nombre(a[0])}
      y2={nombre(a[1])}
      data-lumiere={bleu ? 'bleu' : surface ? 'surface' : undefined}
    >
      {arrets.map(([place, opacite]) => (
        <stop key={place} className="fx-trait-teinte" offset={place} stopOpacity={opacite} />
      ))}
    </linearGradient>
  );
}

/** A round mark: full, what he decides ; a ring, the price that is held or the place it goes to. */
export function Point({
  x,
  y,
  r = 5.5,
  anneau = false,
  marque,
}: {
  x: number;
  y: number;
  r?: number;
  anneau?: boolean;
  marque: string;
}) {
  return (
    <circle
      className={anneau ? 'fx-trait-repere' : 'fx-trait-point'}
      data-point={marque}
      cx={x}
      cy={y}
      r={r}
    />
  );
}

/** A soft light, round or flat, that melts before its edge. */
export function Halo({
  id,
  x,
  y,
  rx,
  ry = rx,
  force,
}: {
  id: string;
  x: number;
  y: number;
  rx: number;
  ry?: number;
  force: number;
}) {
  return (
    <g className="fx-trait-halo" data-lumiere="bleu">
      <defs>
        <radialGradient id={id}>
          {(
            [
              [0, 1],
              [0.25, 0.72],
              [0.5, 0.34],
              [0.75, 0.1],
              [1, 0],
            ] as const
          ).map(([place, part]) => (
            <stop
              key={place}
              className="fx-trait-teinte"
              offset={place}
              stopOpacity={nombre(part * force)}
            />
          ))}
        </radialGradient>
      </defs>
      <ellipse cx={x} cy={y} rx={rx} ry={ry} style={peint(id)} />
    </g>
  );
}

/** The sides of a veil: they melt without a crease. */
export const COTES: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.12, 0.28],
  [0.28, 0.74],
  [0.45, 1],
  [0.6, 0.96],
  [0.75, 0.66],
  [0.9, 0.18],
  [1, 0],
];

/** A veil: what it covers shows through its fade, so a ground melts on its sides too. */
export function Voile({
  id,
  fondu,
  largeur,
  hauteur,
}: {
  id: string;
  fondu: string;
  largeur: number;
  hauteur: number;
}) {
  return (
    <mask
      id={id}
      maskUnits="userSpaceOnUse"
      x={0}
      y={0}
      width={largeur}
      height={hauteur}
      style={{ maskType: 'alpha' }}
    >
      <rect
        className="fx-trait-voile"
        x={0}
        y={0}
        width={largeur}
        height={hauteur}
        style={peint(fondu)}
      />
    </mask>
  );
}

/** The blur of a glow, over the whole drawing and a little around it. */
export function Flou({
  id,
  largeur,
  hauteur,
  force,
}: {
  id: string;
  largeur: number;
  hauteur: number;
  force: number;
}) {
  return (
    <filter
      id={id}
      filterUnits="userSpaceOnUse"
      x={-30}
      y={-30}
      width={largeur + 60}
      height={hauteur + 60}
    >
      <feGaussianBlur stdDeviation={force} />
    </filter>
  );
}
