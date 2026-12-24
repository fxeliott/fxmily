'use client';

import { useId } from 'react';

import type { SchemaProps } from './commun';
import { CadreRef } from './ref-cadre';
import { PHOTOS } from './ref-photos';

/**
 * Reference `ref-reminiscences` (module 4, card « Le retournement déjà connu »). The title of « Reminiscences of a
 * Stock Operator » (Edwin Lefèvre, 1923), set in the light, no cover copied, and a tape of quotes that moves on by exactly one
 * motif: the same reversal (a double top, then the break) passes again and again, marked in his blue. The words are
 * the narrator's, a character inspired by Jesse Livermore, never Livermore's own (sources in the report of LOT-M4).
 */
export const LEGENDE =
  "Reminiscences of a Stock Operator, d'Edwin Lefèvre (1923) : son narrateur, inspiré de Jesse Livermore, dit qu'il n'y a rien de nouveau à Wall Street ; ce qui arrive en bourse aujourd'hui est déjà arrivé, et arrivera encore.";
export const DESCRIPTION =
  'Le titre Reminiscences of a Stock Operator, Edwin Lefèvre, 1923, et un ruban de cotations qui défile : le même retournement y repasse trois fois, marqué en bleu.';

/** One motif of the tape, in its own frame: a push, a pause, a push, a double top, the break, the flat. */
const MOTIF = [
  [0, 32],
  [12, 22],
  [20, 27],
  [34, 12],
  [42, 17],
  [50, 12],
  [64, 30],
  [80, 32],
  [86, 30],
] as const;
/** The reversal inside it: the double top and the break. */
const RETOURNEMENT = MOTIF.slice(3, 7);
/** The tape repeats its motif every 90 ; it moves on by one period, in three ticks of 30. */
export const PERIODE = 90;
const DEPART = 10;
const enRuban = (k: number, [x, y]: readonly [number, number]) =>
  `${DEPART + k * PERIODE + x},${y + 4}`;
const COURS = [-2, -1, 0, 1, 2, 3].flatMap((k) => MOTIF.map((p) => enRuban(k, p))).join(' ');
const MOTIFS = [0, 1, 2].map((k) => RETOURNEMENT.map((p) => enRuban(k, p)).join(' '));

export function Schema({ id }: SchemaProps) {
  const fondu = useId();
  return (
    <CadreRef
      id={id}
      classe="fx-ref-reminiscences"
      legende={LEGENDE}
      photo={PHOTOS['ref-reminiscences']}
    >
      <svg
        className="fx-ref-reminiscences-dessin"
        viewBox="0 0 300 186"
        role="img"
        aria-label={DESCRIPTION}
      >
        <line className="fx-ref-reminiscences-filet" x1="136" y1="4" x2="164" y2="4" />
        <text className="fx-ref-reminiscences-titre" x="150" y="40" textAnchor="middle">
          Reminiscences
        </text>
        <text className="fx-ref-reminiscences-titre" x="150" y="68" textAnchor="middle">
          of a Stock Operator
        </text>
        <text className="fx-ref-reminiscences-auteur" x="150" y="98" textAnchor="middle">
          Edwin Lefèvre, 1923
        </text>
        <linearGradient id={`${fondu}-bords`}>
          <stop offset="0" stopOpacity="0" />
          <stop offset="0.14" stopOpacity="1" />
          <stop offset="0.86" stopOpacity="1" />
          <stop offset="1" stopOpacity="0" />
        </linearGradient>
        <mask id={fondu} className="fx-ref-reminiscences-bords">
          <rect y="116" width="300" height="70" fill={`url(#${fondu}-bords)`} />
        </mask>
        <g mask={`url(#${fondu})`}>
          <svg x="0" y="120" width="300" height="64" viewBox="0 0 300 64">
            <g className="fx-ref-reminiscences-tic-1">
              <g className="fx-ref-reminiscences-tic-2">
                <g className="fx-ref-reminiscences-tic-3">
                  {/* The crowd of style A under the tape: the same quotes, fainter at each line. */}
                  {[4, 3, 2, 1].map((k) => (
                    <polyline
                      key={k}
                      className="fx-ref-reminiscences-foule"
                      points={COURS}
                      transform={`translate(0 ${k * 6})`}
                      opacity={0.5 - k * 0.1}
                    />
                  ))}
                  <polyline className="fx-ref-reminiscences-cours" points={COURS} />
                  {MOTIFS.map((points, k) => (
                    <g key={points} className="fx-ref-reminiscences-motif" data-rang={k}>
                      <polyline className="fx-ref-reminiscences-lueur" points={points} />
                      <polyline points={points} />
                    </g>
                  ))}
                </g>
              </g>
            </g>
          </svg>
        </g>
      </svg>
    </CadreRef>
  );
}
