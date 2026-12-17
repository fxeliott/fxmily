'use client';

import { useId, useState, type CSSProperties } from 'react';

import { Enligne } from '../bloc-texte';
import { COPY as T } from '@/lib/pedagogie/copy';
import { TOUT, xDe } from '@/lib/pedagogie/gravure/m25b-marche';
import { MARCHES, MARGE, TRAITS, W, prix } from '@/lib/pedagogie/gravure/trois-double-bottoms';

import { SurfaceSchema, useMouvementPermis, type SchemaProps } from './commun';
import { Main, MarcheLue, boite, seLit } from './m4a-marche';
import { partDe, sansPoint } from './m25b-marche';
import { Tenue, type Avance } from './tenue';

/**
 * Module 4, « un double bottom sans nom »: one W, three markets, one time. The thin W ahead of the hand is the same in the
 * three fields: the name. The candles are not: how it begins, how it goes on, how it ends, and what came before. The hand,
 * one light across the three, reads them at once, and what is read takes the place of the name. No word says which one is
 * worth more: the member reads it.
 */
const lire: Avance = (t, racine) => {
  const x = xDe(t, MARGE);
  racine.querySelectorAll<HTMLElement>('.fx-doubles-champ').forEach((champ, k) => {
    champ.style.setProperty('--fx-main-y', partDe(prix(k, x)));
  });
};

const DEDANS = boite(TOUT, TOUT);
export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  const cle = useId();
  const trois = lignes.slice(0, MARCHES.length);
  return (
    <SurfaceSchema
      id={id}
      className="fx-doubles"
      consigne={T['schema.tenue.consigne']}
      onRejouer={permis ? () => setTour((t) => t + 1) : undefined}
    >
      <Tenue
        className="fx-doubles-temps"
        rejeu={tour}
        duree={4200}
        marge={MARGE / TOUT}
        decritPar={trois.map((_, k) => `${cle}-${k}`).join(' ')}
        onAvance={lire}
      >
        <div
          className="fx-m25b-dessin fx-doubles-trois"
          style={{ '--fx-m25b-marge': `${MARGE}%` } as CSSProperties}
        >
          <span className="fx-main-halo fx-doubles-lueur" aria-hidden="true" />
          {trois.map((ligne, k) => (
            <div key={k} className="fx-doubles-rang">
              {/* Its own words: a mouse on them selects them, it does not hold the drawing. */}
              <p className="fx-doubles-nom" id={`${cle}-${k}`} onPointerDown={seLit}>
                <Enligne texte={sansPoint(ligne)} videoId={videoId} onRevoir={onRevoir} />
              </p>
              <div
                className="fx-doubles-champ"
                aria-hidden="true"
                style={{ '--fx-main-fin': partDe(prix(k, TOUT)) } as CSSProperties}
              >
                <span className="fx-main-fil" />
                <svg className="fx-doubles-w" {...DEDANS}>
                  <path d={W} />
                </svg>
                <MarcheLue traits={TRAITS[k]} large={TOUT} haut={TOUT} />
                <Main />
              </div>
            </div>
          ))}
        </div>
      </Tenue>
      {lignes.slice(MARCHES.length).map((ligne, k) => (
        <p key={k} className="fx-m25b-phrase fx-doubles-suite">
          <Enligne texte={ligne} videoId={videoId} onRevoir={onRevoir} />
        </p>
      ))}
    </SurfaceSchema>
  );
}
