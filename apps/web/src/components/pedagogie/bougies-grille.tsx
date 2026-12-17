import { useId } from 'react';

import { COPY } from '@/lib/pedagogie/copy';

import {
  Chandelles,
  COTES,
  Flou,
  Fondu,
  Halo,
  peint,
  Point,
  trace,
  Voile,
  type Chandelle,
} from './lumiere-traits';

/**
 * The four small price charts of the grid « Ta décision » x
 * « Le résultat ». The grid is the product of its two axes: in a column the set-up is the same (candles 1 to 4, the
 * entry at the close of the fourth) ; in a row the future has the same shape (candles 5 to 7). The decision reads left
 * of the entry, the result right of it, and the verdict follows the column, never the row.
 *
 * In the plan, the entry is inside the zone after the pull-back ; out of the plan, it is at the top of a large candle,
 * far above the same zone (chasing the price). The level the seventh candle touches (objective for a gain, stop for a
 * loss) is drawn in principal text with a ring on the contact, the other one secondary. A long only: one direction, so
 * that only the decision and the result change. No figure, no price scale, no ratio drawn round (43/13 and 14/11).
 *
 * Drawn in light: 448 x 184 at a desk, 1 unit = 1 CSS px and never wider ; the width of its card on a phone. Full
 * candles in the colours of TradingView (product decision, the grid of judgment included: the candles say what the
 * market did, the verdict of the cell says the decision), soft corners, lit from above ; the zone a round band of his
 * blue that melts to the right ; the entry his blue point ; the two levels full lines that melt toward their name, the
 * touched one whole ; in the key cell, between the entry and the stop, the light the price covered. Each level is named at
 * the end of its line, in HTML (14 px at every scale: a word inside a scaled drawing grows and shrinks with it). His
 * blue on the stop, its ring and its light in the key cell. Red and green on the candles only, never on a cell, its
 * verdict nor the person. Still: no motion.
 */

/** Open, close, high, low, in units of the scenario (0 to 80, a smaller y is a higher price). */
export type Bougie = readonly [ouverture: number, cloture: number, haut: number, bas: number];
export type Colonne = 'dans' | 'hors';
export type Rang = 'gain' | 'perte';
export type Niveau = 'objectif' | 'entree' | 'stop';

/** The drawing at a desk, 1 unit = 1 CSS px ; narrower on a phone, never wider. */
export const BOITE = { largeur: 448, hauteur: 184 } as const;
const PAS = 37;
export const CORPS = 16;
/** A price of the scenario in units of the drawing. */
export const yDessin = (v: number) => 2.5 * v - 8;
/** The middle of candle i: its body around it, its wick on it. */
export const xMeche = (i: number) => 20 + PAS * i;
/** The zone of the plan, the same band in the four cells, and the objective, the same level in the four cells. */
export const ZONE = { haut: 49, bas: 60.5 } as const;
export const FIN_ZONE = 330;
export const OBJECTIF = 12.5;
/** The three levels leave from the wick of the entry candle (the fourth) and run to the right, then their names. */
export const DEBUT_NIVEAUX = xMeche(3);
export const FIN_NIVEAUX = 316;
export const NIVEAUX: readonly Niveau[] = ['objectif', 'entree', 'stop'];

export const MISES_EN_PLACE: Readonly<
  Record<Colonne, { entree: number; stop: number; bougies: readonly Bougie[] }>
> = {
  // In the plan: the pull-back enters the zone, the entry is inside it, the stop under it.
  dans: {
    entree: 55.5,
    stop: 68.5,
    bougies: [
      [20, 30, 18, 32],
      [30, 25, 23, 33],
      [25, 42, 24, 44],
      [42, 55, 40, 59],
    ],
  },
  // Out of the plan: the price leaves the zone without you, you enter at the top of a large candle.
  hors: {
    entree: 26.5,
    stop: 37.5,
    bougies: [
      [48, 56, 46, 59],
      [56, 50, 49, 60],
      [50, 44, 42, 51],
      [44, 27, 26, 45],
    ],
  },
};

export const AVENIRS: Readonly<Record<Colonne, Readonly<Record<Rang, readonly Bougie[]>>>> = {
  dans: {
    gain: [
      [55, 44, 43, 57],
      [44, 47, 41, 49],
      [47, 16, 12, 48],
    ],
    perte: [
      [55, 51, 49, 57],
      [51, 60, 50, 62],
      [60, 66, 58, 70],
    ],
  },
  hors: {
    gain: [
      [27, 22, 20, 29],
      [22, 25, 21, 27],
      [25, 15, 12, 26],
    ],
    perte: [
      [27, 23, 22, 29],
      [23, 31, 22, 33],
      [31, 36, 30, 39],
    ],
  },
};

/** The whole scenario of a cell: seven candles, its three levels, and the level the seventh candle touches. */
export function scenario(colonne: Colonne, rang: Rang) {
  const m = MISES_EN_PLACE[colonne];
  return {
    bougies: [...m.bougies, ...AVENIRS[colonne][rang]],
    entree: m.entree,
    stop: m.stop,
    objectif: OBJECTIF,
    touche: rang === 'gain' ? ('objectif' as const) : ('stop' as const),
  };
}

/** The seven candles of a cell, in units of the drawing. */
export function chandelles(colonne: Colonne, rang: Rang): readonly Chandelle[] {
  return scenario(colonne, rang).bougies.map(([ouverture, cloture, haut, bas], i) => [
    xMeche(i),
    yDessin(ouverture),
    yDessin(cloture),
    yDessin(haut),
    yDessin(bas),
  ]);
}

/**
 * The chart of one cell and the names of its levels, hidden from a screen reader: the sentence of the cell, in text
 * next to it, says the same thing. The names are placed by the sheet at the end of their lines (one rule per column and
 * level, checked against these numbers by bougies-grille.test.tsx).
 */
export function BougiesCase({
  colonne,
  rang,
  cle = false,
}: {
  colonne: Colonne;
  rang: Rang;
  cle?: boolean;
}) {
  const id = useId();
  const s = scenario(colonne, rang);
  const niveaux: Readonly<Record<Niveau, number>> = {
    objectif: s.objectif,
    entree: s.entree,
    stop: s.stop,
  };
  const entree = yDessin(s.entree);
  const touche = yDessin(niveaux[s.touche]);
  const xContact = xMeche(6);
  return (
    <div className="fx-bougies-cadre" data-colonne={colonne} aria-hidden="true">
      <svg
        className="fx-bougies"
        aria-hidden="true"
        focusable="false"
        data-colonne={colonne}
        data-rang={rang}
        data-cle={cle ? '' : undefined}
        width={BOITE.largeur}
        height={BOITE.hauteur}
        viewBox={`0 0 ${BOITE.largeur} ${BOITE.hauteur}`}
      >
        <defs>
          <Flou id={`${id}-flou`} largeur={BOITE.largeur} hauteur={BOITE.hauteur} force={5} />
          <Fondu
            id={`${id}-zone`}
            de={[0, 0]}
            a={[FIN_ZONE, 0]}
            arrets={[
              [0, 0.26],
              [0.45, 0.2],
              [1, 0],
            ]}
            bleu
          />
          <Fondu
            id={`${id}-sol`}
            de={[0, entree]}
            a={[0, touche]}
            arrets={[
              [0, 0.03],
              [1, 0.46],
            ]}
            bleu
          />
          <Fondu id={`${id}-cotes`} de={[DEBUT_NIVEAUX, 0]} a={[FIN_NIVEAUX, 0]} arrets={COTES} />
          <Voile
            id={`${id}-voile`}
            fondu={`${id}-cotes`}
            largeur={BOITE.largeur}
            hauteur={BOITE.hauteur}
          />
          <Fondu
            id={`${id}-niveau`}
            de={[DEBUT_NIVEAUX, 0]}
            a={[FIN_NIVEAUX, 0]}
            arrets={[
              [0, 0.04],
              [1, 0.55],
            ]}
          />
          <Fondu
            id={`${id}-touche`}
            de={[DEBUT_NIVEAUX, 0]}
            a={[FIN_NIVEAUX, 0]}
            arrets={[
              [0, 0.1],
              [0.55, 1],
            ]}
            bleu={cle}
          />
        </defs>
        {cle ? (
          <Halo id={`${id}-halo`} x={xContact} y={touche} rx={150} ry={58} force={0.42} />
        ) : null}
        <rect
          data-marque="zone"
          x={0}
          y={yDessin(ZONE.haut)}
          width={FIN_ZONE}
          height={yDessin(ZONE.bas) - yDessin(ZONE.haut)}
          rx={10}
          style={peint(`${id}-zone`)}
        />
        {cle && (
          <rect
            data-marque="sol"
            x={DEBUT_NIVEAUX}
            y={Math.min(entree, touche)}
            width={FIN_NIVEAUX - DEBUT_NIVEAUX}
            height={Math.abs(touche - entree)}
            style={peint(`${id}-sol`)}
            mask={`url(#${id}-voile)`}
          />
        )}
        {NIVEAUX.map((n) => (
          <line
            key={n}
            data-marque={n}
            data-touche={s.touche === n ? '' : undefined}
            x1={DEBUT_NIVEAUX}
            y1={yDessin(niveaux[n])}
            x2={FIN_NIVEAUX}
            y2={yDessin(niveaux[n])}
            style={trace(`${id}-${s.touche === n ? 'touche' : 'niveau'}`)}
          />
        ))}
        <Chandelles id={id} bougies={chandelles(colonne, rang)} corps={CORPS} />
        <Point marque="point-entree" x={DEBUT_NIVEAUX} y={entree} r={6} />
        <circle
          data-marque="contact"
          data-touche=""
          data-lumiere={cle ? 'bleu' : undefined}
          cx={xContact}
          cy={touche}
          r={6}
        />
      </svg>
      {NIVEAUX.map((n) => (
        <span
          key={n}
          className="fx-bougies-etiquette"
          data-etiquette={n}
          data-touche={s.touche === n ? '' : undefined}
        >
          {COPY[`schema-module.independance-education.cle-${n}`]}
        </span>
      ))}
    </div>
  );
}
