'use client';

import type { CSSProperties } from 'react';

import { Enligne } from '../bloc-texte';
import { COPY as T } from '@/lib/pedagogie/copy';

import { SurfaceSchema, type SchemaProps } from './commun';

/**
 * Module 4, « ta définition se corrige »: the two shapes he drew by hand beside his chart, to be defined by the member. The
 * points are read on the still of the video (one unit is one pixel of it): the answer judges the
 * shape, so nothing is smoothed nor evened out. One scale for both, and no word on the drawing: naming a push is the exercise.
 */
type Point = readonly [x: number, y: number];
export const TRACES: readonly [readonly Point[], readonly Point[]] = [
  // prettier-ignore
  [
    [25, 349], [139, 63], [139, 121], [162, 110], [170, 162], [192, 144], [192, 207], [230, 177], [223, 238],
    [269, 222], [269, 278], [314, 260], [322, 297], [413, 58], [420, 124], [443, 100], [443, 143], [474, 131],
    [474, 188], [511, 186], [511, 256], [542, 245], [549, 293], [579, 298], [588, 312],
  ],
  // prettier-ignore
  [
    [87, 309], [155, 95], [170, 123], [193, 60], [223, 303], [246, 237], [254, 254], [269, 198], [284, 222],
    [307, 167], [314, 191], [322, 137], [337, 159], [352, 106], [368, 130], [375, 88], [390, 109], [405, 73],
    [421, 99], [428, 78], [443, 96], [459, 70], [512, 299],
  ],
];
/** The room of a stroke around the shape. */
const BORD = 6;
const Y = TRACES.flat().map(([, y]) => y);
const [HAUT, BAS] = [Math.min(...Y) - BORD, Math.max(...Y) + BORD];
const largeur = (t: readonly Point[]) => t.at(-1)![0] - t[0]![0] + 2 * BORD;
const LARGE = Math.max(...TRACES.map(largeur));
const NOMS = [T['schema.deux-traces.0'], T['schema.deux-traces.1']];

export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  const texte = { videoId, onRevoir };
  return (
    <SurfaceSchema id={id} className="fx-traces">
      <div
        className="fx-traces-champ"
        style={{ '--colonnes': TRACES.map((t) => `${largeur(t)}fr`).join(' ') } as CSSProperties}
      >
        {TRACES.map((t, k) => (
          <div key={k} style={{ '--part': largeur(t) / LARGE } as CSSProperties}>
            <p className="fx-traces-nom">
              <Enligne texte={lignes[k] ?? ''} {...texte} />
            </p>
            <svg
              role="img"
              aria-label={NOMS[k]}
              viewBox={`${t[0]![0] - BORD} ${HAUT} ${largeur(t)} ${BAS - HAUT}`}
              focusable="false"
            >
              <polyline
                points={t.map((p) => p.join(',')).join(' ')}
                vectorEffect="non-scaling-stroke"
              />
              {/* Where his line stops, before what comes next: a point, as at the end of a path on a chart. */}
              <path d={`M${t.at(-1)!.join(' ')}h0`} vectorEffect="non-scaling-stroke" />
            </svg>
          </div>
        ))}
      </div>
      {lignes.slice(TRACES.length).map((ligne, k) => (
        <p key={k} className="fx-traces-legende">
          <Enligne texte={ligne} {...texte} />
        </p>
      ))}
    </SurfaceSchema>
  );
}
