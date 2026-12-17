'use client';

import type { SchemaProps } from './commun';
import { CadreRef } from './ref-cadre';
import { PHOTOS } from './ref-photos';

/**
 * Reference `ref-bns-2015` (module 1, question 9 of the grid and the card of the stop). The EUR/CHF held at 1.20 by a
 * floor, then the cliff of 15 January 2015 at the announcement of the Swiss National Bank. Three public levels only,
 * sourced in the report: 1.20 before, near 0.85 in the minutes after, near 1.04 later that day ; the path between
 * them is a schematic line, not a recorded tick chart. The floor, his blue, ends where the announcement is: the rule
 * that held the price is gone, and the price does not stop at the levels on its way down. No logo of the bank: its mark
 * is its name in five lines, unreadable at the size of this drawing, and an authority's emblem may read as a backing.
 */
export const LEGENDE =
  "EUR/CHF, 15 janvier 2015 : à 10 h 30, la Banque nationale suisse abandonne le cours plancher de 1,20 franc pour un euro. Dans les minutes qui suivent, l'euro tombe vers 0,85 franc, puis remonte vers 1,04 dans la journée.";
export const DESCRIPTION =
  "Courbe de l'EUR/CHF : collée au plancher de 1,20 toute la matinée, puis une chute presque verticale vers 0,85 à l'annonce de 10 h 30, et une remontée vers 1,04.";

/** A price in francs for one euro, as a height of the drawing (0.80 at the bottom, 1.25 at the top). */
export const yDe = (prix: number) => Math.round((20 + ((1.25 - prix) / 0.45) * 150) * 10) / 10;
/** Where the announcement falls on the line of time. */
export const HEURE_X = 150;
const BAS = { x: 154, y: yDe(0.85) };
const FIN = { x: 284, y: yDe(1.04) };
const PLANCHER = yDe(1.2);

/** Held on the floor: a hair above it, all morning. */
const AVANT = [16, 34, 52, 70, 88, 106, 124, 142, HEURE_X]
  .map((x, k) => `${x},${PLANCHER - 2 - (k % 3 === 1 ? 1.5 : k % 3 === 2 ? 0.5 : 0)}`)
  .join(' ');
const CHUTE = `${HEURE_X},${PLANCHER - 2} ${BAS.x},${BAS.y}`;
const REPRISE = [
  [BAS.x, BAS.y],
  [162, yDe(0.95)],
  [170, yDe(0.91)],
  [182, yDe(1.0)],
  [196, yDe(0.97)],
  [212, yDe(1.05)],
  [230, yDe(1.02)],
  [252, yDe(1.06)],
  [270, yDe(1.03)],
  [FIN.x, FIN.y],
]
  .map(([x, y]) => `${x},${y}`)
  .join(' ');

export function Schema({ id }: SchemaProps) {
  return (
    <CadreRef id={id} classe="fx-ref-bns-2015" legende={LEGENDE} photo={PHOTOS['ref-bns-2015']}>
      <svg
        className="fx-ref-bns-2015-dessin"
        viewBox="0 0 300 190"
        role="img"
        aria-label={DESCRIPTION}
      >
        <line className="fx-ref-bns-2015-axe" x1="16" y1="178" x2="292" y2="178" />
        <line
          className="fx-ref-bns-2015-plancher"
          x1="16"
          y1={PLANCHER}
          x2={HEURE_X}
          y2={PLANCHER}
        />
        <text className="fx-ref-bns-2015-mot-plancher" x="16" y={PLANCHER + 22}>
          plancher 1,20
        </text>
        <polyline className="fx-ref-bns-2015-cours fx-ref-bns-2015-avant" points={AVANT} />
        <g className="fx-ref-bns-2015-annonce">
          <line className="fx-ref-bns-2015-heure" x1={HEURE_X} y1="26" x2={HEURE_X} y2="178" />
          <text className="fx-ref-bns-2015-fort" x={HEURE_X} y="14" textAnchor="middle">
            10 h 30
          </text>
        </g>
        <polyline className="fx-ref-bns-2015-cours fx-ref-bns-2015-chute" points={CHUTE} />
        <g className="fx-ref-bns-2015-bas">
          <circle className="fx-ref-bns-2015-point" cx={BAS.x} cy={BAS.y} r="3" />
          <text className="fx-ref-bns-2015-fort" x={BAS.x + 10} y={BAS.y + 6}>
            0,85
          </text>
        </g>
        <polyline className="fx-ref-bns-2015-cours fx-ref-bns-2015-reprise" points={REPRISE} />
        <g className="fx-ref-bns-2015-fin">
          <circle className="fx-ref-bns-2015-point" cx={FIN.x} cy={FIN.y} r="3" />
          <text className="fx-ref-bns-2015-fort" x={FIN.x} y={FIN.y - 14} textAnchor="end">
            1,04
          </text>
        </g>
      </svg>
    </CadreRef>
  );
}
