'use client';

import type { SchemaProps } from './commun';
import { CadreRef } from './ref-cadre';
import { PHOTOS } from './ref-photos';

/**
 * Reference `ref-reminiscences` (module 4, card « Le retournement déjà connu »). A typographic cover of « Reminiscences
 * of a Stock Operator » (Edwin Lefèvre, 1923), drawn, not copied, and a tape of quotes that moves on by exactly one
 * motif: the same reversal (a double top, then the break) passes again and again, marked in his blue. The words are
 * the narrator's, a character inspired by Jesse Livermore, never Livermore's own (sources in the report of LOT-M4).
 */
export const LEGENDE =
  "Reminiscences of a Stock Operator, d'Edwin Lefèvre (1923) : son narrateur, inspiré de Jesse Livermore, dit qu'il n'y a rien de nouveau à Wall Street ; ce qui arrive en bourse aujourd'hui est déjà arrivé, et arrivera encore.";
export const DESCRIPTION =
  'Couverture typographique de Reminiscences of a Stock Operator, Edwin Lefèvre, 1923, et un ruban de cotations qui défile : le même retournement y repasse trois fois, marqué en bleu.';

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
  return (
    <CadreRef
      id={id}
      classe="fx-ref-reminiscences"
      legende={LEGENDE}
      photo={PHOTOS['ref-reminiscences']}
    >
      <svg
        className="fx-ref-reminiscences-dessin"
        viewBox="0 0 300 230"
        role="img"
        aria-label={DESCRIPTION}
      >
        <rect
          className="fx-ref-reminiscences-couverture"
          x="75"
          y="4"
          width="150"
          height="152"
          rx="6"
        />
        <path
          className="fx-ref-reminiscences-arete"
          d="M81 4.75 H219 Q224.25 4.75 224.25 10 V150"
        />
        <text className="fx-ref-reminiscences-titre" x="150" y="44" textAnchor="middle">
          Reminiscences
        </text>
        <text className="fx-ref-reminiscences-titre" x="150" y="64" textAnchor="middle">
          of a Stock
        </text>
        <text className="fx-ref-reminiscences-titre" x="150" y="84" textAnchor="middle">
          Operator
        </text>
        <line className="fx-ref-reminiscences-filet" x1="128" y1="102" x2="172" y2="102" />
        <text className="fx-ref-reminiscences-auteur" x="150" y="126" textAnchor="middle">
          Edwin Lefèvre
        </text>
        <text className="fx-ref-reminiscences-auteur" x="150" y="145" textAnchor="middle">
          1923
        </text>
        <rect className="fx-ref-reminiscences-ruban" x="0" y="176" width="300" height="52" rx="8" />
        <svg x="0" y="176" width="300" height="52" viewBox="0 0 300 52">
          <g className="fx-ref-reminiscences-tic-1">
            <g className="fx-ref-reminiscences-tic-2">
              <g className="fx-ref-reminiscences-tic-3">
                <polyline className="fx-ref-reminiscences-cours" points={COURS} />
                {MOTIFS.map((points, k) => (
                  <polyline
                    key={points}
                    className="fx-ref-reminiscences-motif"
                    data-rang={k}
                    points={points}
                  />
                ))}
              </g>
            </g>
          </g>
        </svg>
      </svg>
    </CadreRef>
  );
}
