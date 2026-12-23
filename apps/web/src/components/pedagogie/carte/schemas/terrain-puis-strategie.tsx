'use client';

import { useId, useState, type CSSProperties } from 'react';

import { LigneDuBloc, teteEtSuite } from './ligne-du-bloc';
import { COPY as T } from '@/lib/pedagogie/copy';
import { TOUT, venu, xDe } from '@/lib/pedagogie/gravure/m25b-marche';
import {
  BOUGIES,
  BOUTS,
  CONFIRMATIONS,
  DEMI,
  FLOU,
  MARGE,
  X_BOUTS,
  X_FIN,
  luA,
  prix,
} from '@/lib/pedagogie/gravure/terrain-puis-strategie';

import { SurfaceSchema, useMouvementPermis, type SchemaProps } from './commun';
import { Lueur, Main, boite } from './m4a-marche';
import { Marche, partDe, sansPoint } from './m25b-marche';
import { Tenue, type Avance } from './tenue';

/**
 * Module 5, « la stratégie vient après »: the market is there from the start, a thread of ink without a shape: not
 * read. The hand brings its candles out, left to right. Only then, on the candles already read, the confirmations of the
 * strategy stand one by one ; the price holds still. At the end, one under the other, the same open round: a
 * position, or none. What the market does next is not drawn.
 */
const DITS = [MARGE, luA(CONFIRMATIONS[0]![0]), X_BOUTS + 5] as const;
const lire: Avance = (t, racine) => {
  const x = xDe(t, MARGE);
  const poser = (nom: string, v: number | string) => racine.style.setProperty(nom, String(v));
  poser('--fx-main-y', partDe(prix(Math.min(x, X_FIN))));
  poser('--fx-main-la', (1 - venu(x, X_FIN - 2, 6)).toFixed(3));
  poser('--fx-terrain-monte', venu(x, 50, 12).toFixed(3));
  poser('--fx-terrain-bout', venu(x, X_BOUTS, 10).toFixed(3));
  racine.querySelectorAll<HTMLElement>('.fx-terrain-point').forEach((e, k) => {
    const la = venu(x, luA(CONFIRMATIONS[k]?.[0] ?? 0), 3);
    e.style.setProperty('--fx-terrain-la', la.toFixed(3));
  });
  racine.parentElement?.querySelectorAll<HTMLElement>('.fx-terrain-dit').forEach((e, k) => {
    e.dataset['dit'] = x >= (DITS[k] ?? 0) ? '1' : '0';
  });
};

export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  const cle = useId();
  const bouts = sansPoint(teteEtSuite(lignes[2] ?? '').suite).split(', ou ');
  return (
    <SurfaceSchema
      id={id}
      className="fx-terrain"
      consigne={T['schema.tenue.consigne-point']}
      onRejouer={permis ? () => setTour((t) => t + 1) : undefined}
    >
      <Tenue
        rejeu={tour}
        duree={4200}
        marge={MARGE / TOUT}
        decritPar={lignes.map((_, i) => `${cle}-${i}`).join(' ')}
        onAvance={lire}
      >
        <div
          className="fx-m25b-dessin fx-terrain-dessin"
          aria-hidden="true"
          style={
            {
              '--fx-m25b-marge': `${MARGE}%`,
              '--fx-main-fin': partDe(prix(X_FIN)),
            } as CSSProperties
          }
        >
          <Lueur />
          <span className="fx-terrain-flou">
            <svg className="fx-sans-main" {...boite(TOUT, TOUT)}>
              <path d={FLOU} />
            </svg>
          </span>
          <span className="fx-terrain-net">
            <Marche className="fx-sans-main" bougies={BOUGIES} demi={DEMI} />
          </span>
          <div className="fx-sans-main" data-groupe="">
            {CONFIRMATIONS.map(([x, y]) => (
              <span
                key={x}
                className="fx-main-pose fx-terrain-point"
                style={{ left: partDe(x), top: partDe(y) }}
              />
            ))}
          </div>
          <span className="fx-terrain-lumiere" style={{ top: partDe((BOUTS[0] + BOUTS[1]) / 2) }} />
          <Main />
          <div className="fx-sans-main fx-terrain-bouts" data-groupe="">
            {BOUTS.map((y, k) => (
              <span
                key={y}
                className="fx-terrain-bout"
                data-bout={k === 0 ? 'position' : 'aucune'}
                style={{ top: partDe(y) }}
              >
                <span className="fx-terrain-rond" />
                <span className="fx-terrain-mot">{bouts[k]}</span>
              </span>
            ))}
          </div>
        </div>
      </Tenue>
      <div className="fx-m25b-phrases fx-terrain-phrases">
        {lignes.map((ligne, i) => (
          <p key={i} id={`${cle}-${i}`} className="fx-m25b-phrase fx-terrain-dit">
            <LigneDuBloc ligne={ligne} videoId={videoId} onRevoir={onRevoir} />
          </p>
        ))}
      </div>
    </SurfaceSchema>
  );
}
