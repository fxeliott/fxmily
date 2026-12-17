'use client';

import { useId, useState, type CSSProperties } from 'react';

import { yDe } from '@/lib/pedagogie/gravure/m25b-marche';
import {
  BOUGIES,
  COLONNES,
  COURT,
  COURTES,
  DEMI,
  ENTREE,
  LARGE,
  X_ENTREE,
  ZONE,
  perles,
  positionA,
  yPerle,
  yStop,
} from '@/lib/pedagogie/gravure/meme-risque-deux-stops';

import { Enligne } from '../bloc-texte';
import { SurfaceSchema, useMouvementPermis, type SchemaProps } from './commun';
import { LigneDuBloc } from './ligne-du-bloc';
import { Marche, partDe, sansPoint } from './m25b-marche';
import { Fil, tendre } from './m4a-marche';
import { Tenue, type Avance } from './tenue';

/**
 * Schema `meme-risque-deux-stops` (module 2, the position tool). One market, one entry, and two stops that hang from it, each
 * a thread with a round at its end. Beside each, what he risks: twelve pearls, as deep as the stop is far, as wide as the
 * size ; over the two heaps, what they are, in the words of the title. The short one stays. He pulls the other one away: the same twelve go down into the room it makes, so there are fewer
 * side by side. The zone and the price are the market's ; the entry is posed after the price turned in the zone, never at
 * the first touch, and nothing is drawn after it.
 */
const MARGE = 0.06;
const STOPS = ['court', 'large'] as const;
type Stop = (typeof STOPS)[number];
const A_LA_FIN = {
  court: { rangs: COURT, places: COURTES },
  large: { rangs: LARGE.a, places: perles(LARGE.a) },
} as const;
const COLONNE = '--fx-stops-c';
const tirer: Avance = (t, racine) => {
  const { rangs } = positionA(t);
  const la = racine.querySelector('[data-stop="large"]');
  tendre(la?.querySelector<HTMLElement>('[data-fil]') ?? null, yDe(ENTREE), yStop(rangs));
  la?.querySelectorAll<HTMLElement>('[data-bout]').forEach((e) => {
    e.style.top = partDe(yStop(rangs));
  });
  const places = perles(rangs);
  la?.querySelectorAll<HTMLElement>('.fx-stops-perle').forEach((e, k) => {
    const place = places[k];
    if (!place) return;
    e.style.setProperty(COLONNE, place[0].toFixed(3));
    e.style.top = partDe(yPerle(place[1]));
  });
};
const PLACE = {
  '--fx-stops-entree': partDe(yDe(ENTREE)),
  '--fx-stops-depuis': partDe(X_ENTREE),
  '--fx-stops-jusque': partDe(COLONNES.large),
  '--fx-stops-zone': partDe(yDe(ZONE.haut)),
  '--fx-stops-zone-h': partDe(ZONE.haut - ZONE.bas),
} as CSSProperties;

/** One stop, and what is risked to it. */
function Cote({ stop }: { stop: Stop }) {
  const { rangs, places } = A_LA_FIN[stop];
  const x = { left: partDe(COLONNES[stop]) };
  const bout = { ...x, top: partDe(yStop(rangs)) };
  return (
    <div
      className="fx-stops-cote"
      data-stop={stop}
      style={{ '--fx-stops-x': x.left } as CSSProperties}
    >
      {stop === 'large' ? <span className="fx-main-halo" data-bout="" style={bout} /> : null}
      <Fil nom={stop} x={COLONNES[stop]} de={yDe(ENTREE)} a={yStop(rangs)} />
      {places.map(([colonne, rang], k) => (
        <span
          key={k}
          className="fx-stops-perle"
          style={{ [COLONNE]: colonne.toFixed(3), top: partDe(yPerle(rang)) } as CSSProperties}
        />
      ))}
      <span className="fx-main-pose fx-stops-entree" style={x} />
      <span
        className={stop === 'large' ? 'fx-main-bout' : 'fx-main-pose'}
        data-bout=""
        style={bout}
      />
    </div>
  );
}

export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  const cle = useId();
  const [tete, ...stops] = lignes;
  const [, risque] = sansPoint(tete ?? '').split(', ');
  return (
    <SurfaceSchema
      id={id}
      className="fx-stops"
      titre={tete ? <Enligne texte={tete} videoId={videoId} onRevoir={onRevoir} /> : undefined}
      onRejouer={permis ? () => setTour((t) => t + 1) : undefined}
    >
      <Tenue rejeu={tour} marge={MARGE} decritPar={cle} onAvance={tirer}>
        <div className="fx-stops-champ" style={PLACE}>
          <div className="fx-stops-scene" aria-hidden="true">
            <span className="fx-stops-zone" />
            <span className="fx-stops-niveau" />
            {STOPS.map((s) => (
              <Cote key={s} stop={s} />
            ))}
            <Marche bougies={BOUGIES} demi={DEMI} />
            {risque ? <span className="fx-stops-risque">{risque}</span> : null}
          </div>
          <div className="fx-stops-lignes" id={cle}>
            {stops.map((ligne, i) => (
              <p
                key={i}
                data-stop={STOPS[i]}
                style={
                  {
                    '--fx-stops-x': partDe(COLONNES[STOPS[i] ?? 'court']),
                    '--fx-stops-y': partDe(yStop(A_LA_FIN[STOPS[i] ?? 'court'].rangs)),
                  } as CSSProperties
                }
              >
                <LigneDuBloc ligne={ligne} videoId={videoId} onRevoir={onRevoir} />
              </p>
            ))}
          </div>
        </div>
      </Tenue>
    </SurfaceSchema>
  );
}
