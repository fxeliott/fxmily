'use client';

import { useId, useState, type CSSProperties } from 'react';

import { COPY as T } from '@/lib/pedagogie/copy';
import { TOUT, venu, xDe, yDe } from '@/lib/pedagogie/gravure/m25b-marche';
import {
  BAS_1,
  BOUGIES,
  DEBUT,
  DEMI,
  MARGE,
  MILIEU,
  PAS,
  X_BAS,
  X_FIN,
  X_SUIVANTE,
  ZONE_HAUT,
  mesure,
  prix,
} from '@/lib/pedagogie/gravure/poussee-reportee';

import { SurfaceSchema, useMouvementPermis, type SchemaProps } from './commun';
import { LigneDuBloc } from './ligne-du-bloc';
import { Fil, Main, tendre } from './m4a-marche';
import { Marche, former, partDe } from './m25b-marche';
import { Tenue, type Avance } from './tenue';

/**
 * Module 5, « sortir en lisant »: a thread measures a push down as it falls ; during the correction the same thread leaves with
 * the hand, pale, and is set where the next push starts. Its end has no round: it is not a price, it goes out in a wide mist,
 * as wide as the field and without an edge below. The market stops before it. The four sentences light up as their moment
 * comes. The hand has no beam here: a second upright line would be taken for a measure.
 */
const DITS = [MARGE, X_BAS, X_SUIVANTE, X_FIN] as const;
const porter: Avance = (t, racine) => {
  const x = xDe(t, MARGE);
  const m = mesure(x);
  const q = (s: string) => racine.querySelector<HTMLElement>(s);
  const poser = (nom: string, v: number | string) => racine.style.setProperty(nom, String(v));
  poser('--fx-main-y', partDe(prix(x)));
  poser('--fx-reporte-x', partDe(m.x));
  poser('--fx-reporte-haut', partDe(m.haut));
  poser('--fx-reporte-part', x < X_BAS ? 0 : (0.35 + 0.65 * m.posee).toFixed(3));
  poser('--fx-reporte-zone', venu(x, X_SUIVANTE - 4, 12).toFixed(3));
  poser('--fx-reporte-loin', venu(x, X_FIN, 16).toFixed(3));
  poser('--fx-main-la', (1 - venu(x, X_FIN, 8)).toFixed(3));
  tendre(q('[data-fil="prise"]'), yDe(DEBUT.prix), m.prise);
  q('.fx-reporte-bas')?.style.setProperty('top', partDe(m.prise));
  const portee = q('[data-fil="reportee"]');
  tendre(portee, m.haut, m.bas);
  portee?.style.setProperty('left', partDe(m.x));
  // A candle comes out once the hand has gone by: none stands half made behind its round.
  former(q('.fx-m25b-marche'), BOUGIES, PAS, x - PAS / 2);
  racine.parentElement?.querySelectorAll<HTMLElement>('.fx-reporte-dit').forEach((e, k) => {
    e.dataset['dit'] = x >= (DITS[k] ?? 0) ? '1' : '0';
  });
};

export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  const cle = useId();
  const taille = (lignes[1] ?? '').split(',')[0] ?? '';
  const zone = (lignes[2] ?? '').split(', ')[1] ?? '';
  const fin = mesure(TOUT);
  const depart = { left: partDe(DEBUT.x), top: partDe(yDe(DEBUT.prix)) };
  return (
    <SurfaceSchema
      id={id}
      className="fx-reporte"
      consigne={T['schema.tenue.consigne']}
      onRejouer={permis ? () => setTour((t) => t + 1) : undefined}
    >
      <Tenue
        rejeu={tour}
        duree={4200}
        marge={MARGE / TOUT}
        decritPar={lignes.map((_, i) => `${cle}-${i}`).join(' ')}
        onAvance={porter}
      >
        <div
          className="fx-m25b-dessin fx-reporte-dessin"
          aria-hidden="true"
          style={
            {
              '--fx-m25b-marge': `${MARGE}%`,
              '--fx-main-fin': partDe(prix(TOUT)),
              '--fx-reporte-fin-x': partDe(fin.x),
              '--fx-reporte-fin-haut': partDe(fin.haut),
              '--fx-reporte-zone-haut': partDe(yDe(ZONE_HAUT)),
              '--fx-reporte-milieu': partDe(yDe(MILIEU)),
            } as CSSProperties
          }
        >
          <div className="fx-sans-main fx-reporte-fond" data-groupe="">
            <span className="fx-reporte-zone" />
          </div>
          <span className="fx-main-halo" />
          <Fil nom="prise" x={DEBUT.x} de={yDe(DEBUT.prix)} a={yDe(BAS_1)} />
          <Fil nom="reportee" x={fin.x} de={fin.haut} a={fin.bas} />
          <div className="fx-sans-main" data-groupe="">
            <Marche bougies={BOUGIES} demi={DEMI} />
            <span className="fx-main-pose" style={depart} />
            <span
              className="fx-main-pose fx-reporte-bas"
              style={{ left: depart.left, top: partDe(yDe(BAS_1)) }}
            />
          </div>
          <span className="fx-main-pose fx-reporte-debut" />
          <Main />
          <span className="fx-reporte-mot" data-mot="taille">
            {taille}
          </span>
          <span className="fx-reporte-mot" data-mot="zone">
            {zone}
          </span>
        </div>
      </Tenue>
      <div className="fx-m25b-phrases">
        {lignes.map((ligne, i) => (
          <p key={i} id={`${cle}-${i}`} className="fx-m25b-phrase fx-reporte-dit">
            <LigneDuBloc ligne={ligne} videoId={videoId} onRevoir={onRevoir} />
          </p>
        ))}
      </div>
    </SurfaceSchema>
  );
}
