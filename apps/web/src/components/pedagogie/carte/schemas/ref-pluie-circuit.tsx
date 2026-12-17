'use client';

import type { SchemaProps } from './commun';
import { CadreRef } from './ref-cadre';

/**
 * Reference `ref-pluie-circuit` (module 4, card « Le pilote d'un seul circuit »). The same single-seater on the same
 * circuit (the same small map, the same kerb), first in the rain, then dry in the sun, the one light top right. A
 * generic car drawn by hand in profile: a thin nose, a sidepod and its inlet, the airbox, front and rear wings, tyres
 * with their sidewall and rim ; a plain helmet in his blue ; no logo on the car, no team colour, no number. In the rain
 * the water rises behind both wheels ; the car itself is the same drawing in both scenes. Above the two scenes, once,
 * the mark of Formula One (used since 2018), the official mark itself (Wikimedia Commons, « Formula One logo.svg »,
 * public domain), scaled into its box and drawn in one ink, without its registered sign (too small to read): the two
 * strokes of the F, then the 1. It heads the drawing like a title, outside both scenes: it names the
 * sport, not the year of the car. Ayrton Senna is named in the legend for his reputation in the rain only, with no
 * feat in numbers (source in the report of LOT-M4).
 */
export const LEGENDE =
  "Le même circuit, sous la pluie puis sous le soleil : le pilote qui a roulé dans les deux sait s'adapter. Ayrton Senna, champion du monde, reste réputé pour sa maîtrise de la pluie.";
export const DESCRIPTION =
  "Sous le logo de la Formule 1, une monoplace de profil, nez fin, pontons, ailerons avant et arrière, sur le même circuit : d'abord sous la pluie, l'eau soulevée derrière ses roues, puis au sec sous le soleil.";

/** The mark's box above the first scene (its top left corner, its width and height), and its three bands. */
export const LOGO = { x: 16, y: -24, largeur: 64, hauteur: 16 } as const;
export const BANDES_F1 = [
  'M9.05 16L16.15 9.12H16.15C18.94 6.4 20.08 5.99 25.41 5.99H46.68L52.8 0H24.61C17.47 0 15.45 0.68 11.26 4.82L0 16H9.05Z',
  'M19.08 16H10.69L16.89 9.8C19.33 7.36 20.17 6.95 25.54 6.95H45.77L40.16 12.56H25.64C22.98 12.56 22.4 12.68 21.08 14Z',
  'M47.96 16H38.04L54.04 0H64Z',
] as const;

/** The ground of each scene ; the two wheels, of one diameter, the wheelbase about five times it. */
export const SOL = 112;
export const RAYON_PNEU = 14.5;
export const ROUES = [
  { cx: 86, cy: SOL - RAYON_PNEU },
  { cx: 234, cy: SOL - RAYON_PNEU },
] as const;
/** The water lifted behind each wheel, from the back of its tyre, rearwards: x0 y0, control, x1 y1. */
export const GERBES = [
  [72, 110, 52, 109, 30, 106],
  [72, 107, 54, 103, 34, 98],
  [73, 104, 58, 98, 40, 92],
  [220, 110, 206, 110, 192, 108.5],
] as const;
const EMBRUNS = [
  [26, 100, 1.2],
  [30, 93, 1.2],
  [36, 87, 1.2],
  [22, 105, 1],
  [186, 105, 1],
] as const;

const CIRCUIT =
  'M180 34 C176 24 184 14 196 18 L206 22 C212 24 216 20 218 16 C222 10 230 14 228 22 C226 32 216 38 204 36 L188 38 C184 38 181 37 180 34 Z';
/** The car: gearbox, engine cover rising to the airbox, the cockpit, the chassis falling to a thin nose. */
const CAISSE =
  'M62 104 V96 C84 92 108 82 126 72 L134 68 H140 L142 76 L146 80 H170 C186 80 206 86 236 92 L286 95 Q292 96.5 287 99 L246 100 L214 107 H66 Z';
const AILERON_ARRIERE =
  'M42 60 H72 Q74 60 74 62 V88 Q74 90 72 91 L56 98 Q54 99 52 99 H46 Q42 99 42 95 Z';
const AILERON_AVANT =
  'M250 102 L288 100.5 Q293 100.5 293 104 V108 Q293 111 289 111 H253 Q249 111 249 107.5 Z';
const VIBREUR = Array.from({ length: 12 }, (_, k) => 12 + k * 24);
const GOUTTES = [
  [30, 40],
  [58, 52],
  [86, 38],
  [112, 60],
  [140, 44],
  [168, 56],
  [196, 50],
  [224, 62],
  [252, 46],
  [280, 58],
  [44, 74],
  [100, 80],
  [156, 72],
  [212, 82],
  [268, 76],
] as const;
const arrondi = (v: number) => Math.round(v * 10) / 10;
const RAYONS = Array.from({ length: 8 }, (_, k) => {
  const a = (k * Math.PI) / 4;
  return {
    x1: arrondi(268 + 15 * Math.cos(a)),
    y1: arrondi(34 + 15 * Math.sin(a)),
    x2: arrondi(268 + 20 * Math.cos(a)),
    y2: arrondi(34 + 20 * Math.sin(a)),
  };
});
/** The five spokes of a rim around its centre. */
const branches = (cx: number, cy: number) =>
  Array.from({ length: 5 }, (_, k) => {
    const a = (k * 2 * Math.PI) / 5 - Math.PI / 2;
    return {
      x1: arrondi(cx + 3 * Math.cos(a)),
      y1: arrondi(cy + 3 * Math.sin(a)),
      x2: arrondi(cx + 7 * Math.cos(a)),
      y2: arrondi(cy + 7 * Math.sin(a)),
    };
  });

function Roue({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g className="fx-ref-pluie-circuit-roue">
      <circle className="fx-ref-pluie-circuit-pneu" cx={cx} cy={cy} r={RAYON_PNEU} />
      <circle className="fx-ref-pluie-circuit-flanc" cx={cx} cy={cy} r="11.5" />
      <g className="fx-ref-pluie-circuit-jante">
        <circle className="fx-ref-pluie-circuit-disque" cx={cx} cy={cy} r="8.5" />
        {branches(cx, cy).map((b) => (
          <line key={`${b.x2},${b.y2}`} className="fx-ref-pluie-circuit-branche" {...b} />
        ))}
        <circle className="fx-ref-pluie-circuit-moyeu" cx={cx} cy={cy} r="2.2" />
      </g>
    </g>
  );
}

function Voiture() {
  return (
    <g className="fx-ref-pluie-circuit-voiture">
      <path
        className="fx-ref-pluie-circuit-caisse fx-ref-pluie-circuit-aileron-arriere"
        d={AILERON_ARRIERE}
      />
      <path className="fx-ref-pluie-circuit-detail" d="M45 66 L71 64 M45 73 L71 69" />
      <circle className="fx-ref-pluie-circuit-casque" cx="152" cy="75" r="7.5" />
      <path
        className="fx-ref-pluie-circuit-visiere"
        d="M150.5 70.6 H158.07 A7.5 7.5 0 0 1 159.43 74 H150.5 Z"
      />
      <path className="fx-ref-pluie-circuit-caisse" d={CAISSE} />
      <path
        className="fx-ref-pluie-circuit-detail"
        d="M104 101 V95 Q104 89 112 89 H168 M70 104 H212"
      />
      <path
        className="fx-ref-pluie-circuit-prise"
        d="M168 89.5 H174 V100.5 H168 Z M135 70 H140 V74 H136 Z"
      />
      <path
        className="fx-ref-pluie-circuit-caisse fx-ref-pluie-circuit-aileron-avant"
        d={AILERON_AVANT}
      />
      <path className="fx-ref-pluie-circuit-detail" d="M253 106 L289 104.5" />
      {ROUES.map((r) => (
        <Roue key={r.cx} cx={r.cx} cy={r.cy} />
      ))}
    </g>
  );
}

function Temps({ meteo, y }: { meteo: 'pluie' | 'soleil'; y: number }) {
  return (
    <g className="fx-ref-pluie-circuit-temps" data-meteo={meteo} transform={`translate(0 ${y})`}>
      <text className="fx-ref-pluie-circuit-fort" x="16" y="26">
        {meteo === 'pluie' ? 'Sous la pluie' : 'Sous le soleil'}
      </text>
      <path className="fx-ref-pluie-circuit-trace" d={CIRCUIT} />
      <circle className="fx-ref-pluie-circuit-repere" cx="206" cy="22" r="2.5" />
      {meteo === 'soleil' ? (
        <g className="fx-ref-pluie-circuit-astre">
          <circle className="fx-ref-pluie-circuit-soleil" cx="268" cy="34" r="10" />
          {RAYONS.map((r) => (
            <line key={`${r.x2},${r.y2}`} className="fx-ref-pluie-circuit-rayon" {...r} />
          ))}
        </g>
      ) : (
        <g className="fx-ref-pluie-circuit-gouttes">
          {GOUTTES.map(([x, gy]) => (
            <line
              key={`${x},${gy}`}
              className="fx-ref-pluie-circuit-goutte"
              x1={x}
              y1={gy}
              x2={x - 5}
              y2={gy + 12}
            />
          ))}
        </g>
      )}
      <line className="fx-ref-pluie-circuit-sol" x1="0" y1={SOL} x2="300" y2={SOL} />
      {VIBREUR.map((x) => (
        <rect
          key={x}
          className="fx-ref-pluie-circuit-vibreur"
          x={x}
          y={SOL + 1}
          width="12"
          height="5"
        />
      ))}
      <Voiture />
      {meteo === 'pluie' ? (
        <g className="fx-ref-pluie-circuit-gerbes">
          {GERBES.map(([x0, y0, qx, qy, x1, y1]) => (
            <path
              key={`${x0},${y0}`}
              className="fx-ref-pluie-circuit-gerbe"
              d={`M${x0} ${y0} Q${qx} ${qy} ${x1} ${y1}`}
            />
          ))}
          {EMBRUNS.map(([x, ey, r]) => (
            <circle
              key={`${x},${ey}`}
              className="fx-ref-pluie-circuit-embrun"
              cx={x}
              cy={ey}
              r={r}
            />
          ))}
        </g>
      ) : null}
    </g>
  );
}

export function Schema({ id }: SchemaProps) {
  return (
    <CadreRef id={id} classe="fx-ref-pluie-circuit" legende={LEGENDE}>
      <svg
        className="fx-ref-pluie-circuit-dessin"
        viewBox={`0 ${LOGO.y - 4} 300 ${268 - LOGO.y + 4}`}
        role="img"
        aria-label={DESCRIPTION}
      >
        <g className="fx-ref-pluie-circuit-logo" transform={`translate(${LOGO.x} ${LOGO.y})`}>
          {BANDES_F1.map((d) => (
            <path key={d} className="fx-ref-pluie-circuit-bande" d={d} />
          ))}
        </g>
        <Temps meteo="pluie" y={0} />
        <Temps meteo="soleil" y={146} />
      </svg>
    </CadreRef>
  );
}
