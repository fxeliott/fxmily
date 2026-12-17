'use client';

import type { SchemaProps } from './commun';
import { CadreRef } from './ref-cadre';
import { PHOTOS } from './ref-photos';

/**
 * Reference `ref-krach-1987` (module 4, card « Jamais en ligne droite »). The Dow Jones Industrial Average, one close
 * per session from 14 to 26 October 1987, redrawn from public closes (sources in the report of LOT-M4): the slide to
 * Black Monday, the push of the two sessions after it, then its correction. The point of the card is the correction
 * that follows even a very fast push, never "after a crash it goes back up". One step per session: the weekends are
 * not drawn. The close of 15 October is 14 October minus 57.61 points, the close of 23 October is 26 October plus
 * 156.83 points: both changes are sourced, the two closes derived.
 */
export const LEGENDE =
  "Dow Jones, du 14 au 26 octobre 1987, une clôture par séance. Le 19 octobre, il perd 508 points, 22,6 % en une séance. Les deux séances suivantes, il en reprend 57 % d'une seule poussée ; puis vient sa correction, jusqu'au 26 octobre.";
export const DESCRIPTION =
  "Courbe du Dow Jones, une clôture par séance du 14 au 26 octobre 1987 : la chute du 19 octobre, une poussée de deux séances qui reprend plus de la moitié de la chute, puis sa correction jusqu'au 26 octobre.";

/** The closes in points, one per session: 14, 15, 16, 19, 20, 21, 22, 23 and 26 October 1987. */
export const CLOTURES = [
  2412.7, 2355.09, 2246.74, 1738.74, 1841.01, 2027.85, 1950.43, 1950.76, 1793.93,
] as const;
/** The session of Black Monday, and the top of the push that follows it. */
export const LUNDI = 3;
export const SOMMET = 5;
/** A close as a height of the drawing (1700 at the bottom, 2450 at the top) ; a session as a step of 31. */
export const yDe = (points: number) => Math.round((20 + ((2450 - points) / 750) * 150) * 10) / 10;
export const xDe = (seance: number) => 24 + seance * 31;

const P = CLOTURES.map((v, k) => ({ k, x: xDe(k), y: yDe(v) }));
const PARTS = [
  { part: 'avant', de: 0, a: LUNDI },
  { part: 'poussee', de: LUNDI, a: SOMMET },
  { part: 'correction', de: SOMMET, a: CLOTURES.length - 1 },
] as const;

export function Schema({ id }: SchemaProps) {
  return (
    <CadreRef id={id} classe="fx-ref-krach-1987" legende={LEGENDE} photo={PHOTOS['ref-krach-1987']}>
      <svg
        className="fx-ref-krach-1987-dessin"
        viewBox="0 0 300 190"
        role="img"
        aria-label={DESCRIPTION}
      >
        {PARTS.map(({ part, de, a }) => (
          <g key={part} className={`fx-ref-krach-1987-${part}`}>
            <polyline
              className="fx-ref-krach-1987-courbe"
              points={P.slice(de, a + 1)
                .map(({ x, y }) => `${x},${y}`)
                .join(' ')}
            />
            {P.slice(de === 0 ? 0 : de + 1, a + 1).map(({ k, x, y }) => (
              <circle key={k} className="fx-ref-krach-1987-point" cx={x} cy={y} r="2.5" />
            ))}
          </g>
        ))}
        <text className="fx-ref-krach-1987-debut" x={xDe(0)} y="14">
          14 oct.
        </text>
        <text
          className="fx-ref-krach-1987-bas fx-ref-krach-1987-fort"
          x={xDe(LUNDI)}
          y="186"
          textAnchor="middle"
        >
          19 oct.
        </text>
        <text
          className="fx-ref-krach-1987-haut fx-ref-krach-1987-fort"
          x={xDe(SOMMET)}
          y={yDe(CLOTURES[SOMMET]) - 12}
          textAnchor="middle"
        >
          21 oct.
        </text>
        <text className="fx-ref-krach-1987-fin" x={xDe(8) + 8} y="176" textAnchor="end">
          26 oct.
        </text>
      </svg>
      <ul className="fx-ref-krach-1987-cles">
        <li data-serie="baisse">
          <span className="fx-ref-krach-1987-trait" aria-hidden="true" />
          La chute jusqu&apos;au 19
        </li>
        <li data-serie="poussee">
          <span className="fx-ref-krach-1987-trait" aria-hidden="true" />
          La poussée, 20 et 21
        </li>
        <li data-serie="correction">
          <span className="fx-ref-krach-1987-trait" aria-hidden="true" />
          Sa correction, du 22 au 26
        </li>
      </ul>
    </CadreRef>
  );
}
