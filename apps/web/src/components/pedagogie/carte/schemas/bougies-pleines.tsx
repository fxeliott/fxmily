import { useId, type CSSProperties } from 'react';

import {
  REFLETS,
  corpsRond,
  mecheDe,
  placeDe,
  sens,
  type Bougie,
  type Champ,
} from '@/lib/pedagogie/gravure/b-carte5-bougie';

/**
 * The candles of cards 1 and 5, in a box `.fx-bougies`: solid, soft corners, a round wick, lit from above. One drawing per
 * direction, which carries its colour and its glow ; `eteintes`, they carry none: the market that goes on without him.
 * `Bougies` draws them one by one, at every stretch of their field, each with its own share of the time (`styleDe`).
 * `BougiesDUnTrait` draws a whole market in five strokes, in a field that is never stretched: a step of the hand restyles
 * five pieces, never a hundred.
 */
export function Bougies({
  bougies,
  champ,
  eteintes = false,
  styleDe,
}: {
  bougies: readonly Bougie[];
  champ: Champ;
  eteintes?: boolean;
  styleDe?: (rang: number) => CSSProperties;
}) {
  const id = useId();
  const sortes = eteintes ? ([undefined] as const) : (['hausse', 'baisse'] as const);
  return sortes.map((sorte) => (
    <svg
      key={sorte ?? 'eteintes'}
      className="fx-bougies-sens"
      data-bougie={sorte}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${id}${sorte ?? ''}`} x1="0" x2="0" y1="0" y2="1">
          <stop data-jour="haut" offset="0" />
          <stop data-jour="bas" offset="1" />
        </linearGradient>
      </defs>
      {bougies.map((b, rang) => {
        if (sorte && sens(b) !== sorte) return null;
        const { meche, corps } = placeDe(b, champ);
        return (
          <g
            key={b.x}
            className="fx-bougie"
            data-pas={styleDe ? '' : undefined}
            style={
              styleDe
                ? ({
                    ...styleDe(rang),
                    '--ouvre': `${(((b.ouvre - b.haut) / (b.bas - b.haut)) * 100).toFixed(1)}%`,
                  } as CSSProperties)
                : undefined
            }
          >
            <line {...meche} />
            <rect {...corps} style={{ fill: `url("#${id}${sorte ?? ''}")` }} />
          </g>
        );
      })}
    </svg>
  ));
}

/** What a candle, or a whole market, is drawn with: its wicks, its bodies, the light on them. */
export const traitsDe = (bougies: readonly Bougie[], demi: number) => [
  { part: 'meche', d: bougies.map(mecheDe).join('') },
  { part: 'corps', d: bougies.map((b) => corpsRond(b, demi)).join('') },
  ...REFLETS.map((r) => ({
    part: 'reflet',
    d: bougies.map((b) => corpsRond(b, demi, r)).join(''),
  })),
];

export function BougiesDUnTrait({
  bougies,
  champ,
  eteintes = false,
}: {
  bougies: readonly Bougie[];
  champ: Champ;
  eteintes?: boolean;
}) {
  const sortes = eteintes ? ([undefined] as const) : (['hausse', 'baisse'] as const);
  return sortes.map((sorte) => (
    <svg
      key={sorte ?? 'eteintes'}
      className="fx-bougies-sens"
      data-bougie={sorte}
      viewBox={`0 0 ${champ.largeur} ${champ.hauteur}`}
      aria-hidden="true"
      focusable="false"
    >
      {traitsDe(
        bougies.filter((b) => !sorte || sens(b) === sorte),
        champ.demi,
      ).map(({ part, d }, i) => (
        <path key={i} data-part={part} d={d} />
      ))}
    </svg>
  ));
}
