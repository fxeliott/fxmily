'use client';

import { useId, useState } from 'react';

import { SurfaceSchema, useMouvementPermis, type SchemaProps } from './commun';
import { LigneDuBloc } from './ligne-du-bloc';
import {
  Lueur,
  Main,
  MARGE,
  Marche,
  MarcheLue,
  hauteur,
  poserBougie,
  poserHauteur,
} from './m4a-marche';
import { Tenue, type Avance } from './tenue';
import { COPY as T } from '@/lib/pedagogie/copy';
import { sens } from '@/lib/pedagogie/gravure/b-carte5-bougie';
import {
  CHAMP,
  CHAMP_WEEKLY,
  SEMAINES,
  TRAITS,
  epaisse,
  partDeSemaine,
  prixA,
  semaineA,
  semaineDe,
} from '@/lib/pedagogie/gravure/droite-puis-escalier';
import { doux, enPart } from '@/lib/pedagogie/gravure/m4a-marche';

/**
 * Module 4, the straight move and its stairs. One move, seen twice at the same prices: its weekly candles, tall, side by
 * side, straight ; then the small candles they are made of, opened in time, which go up by steps. Under the hand the candle of
 * the week is being made by the small ones: in a pull-back its body goes back, then takes it all again, and nothing of it is
 * left but a wick. That is where a pull-back hides.
 * Not one push nor one pull-back is counted or named here: counting them is his exercise.
 */
const DUREE = 6400;
const K = { weekly: 0, h1: 1 } as const;

const avancer: Avance = (t, racine) => {
  poserHauteur(racine, enPart(prixA(t), CHAMP.hauteur));
  const weekly = racine.closest('figure')?.querySelector('[data-vue="weekly"]');
  const enCours = weekly?.querySelector<SVGSVGElement>('[data-en-cours]');
  if (!weekly || !enCours) return;
  const rang = semaineDe(t);
  const entiere = t >= 1;
  weekly.querySelectorAll<SVGGElement>('svg:not([data-en-cours]) > .fx-bougie').forEach((el, i) => {
    el.dataset['la'] = entiere || i < rang ? '1' : '0';
  });
  enCours.toggleAttribute('data-absente', entiere || t === 0);
  if (entiere) return;
  const b = semaineA(rang, t);
  enCours.dataset['bougie'] = sens(b);
  enCours.style.opacity = doux(partDeSemaine(t) * 3).toFixed(3);
  poserBougie(enCours, epaisse(b), CHAMP_WEEKLY);
};

export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  const cle = useId();
  const texte = { videoId, onRevoir };
  const [weekly, h1] = [lignes[K.weekly], lignes[K.h1]];
  return (
    <SurfaceSchema
      id={id}
      className="fx-escalier"
      consigne={T['schema.tenue.consigne']}
      onRejouer={permis ? () => setTour((n) => n + 1) : undefined}
    >
      <div className="fx-escalier-scene">
        <div className="fx-escalier-vue" data-vue="weekly">
          {weekly ? (
            <p id={`${cle}-weekly`} className="fx-escalier-ligne">
              <LigneDuBloc fort ligne={weekly} {...texte} />
            </p>
          ) : null}
          <div className="fx-m4-champ fx-escalier-champ" aria-hidden="true">
            <Marche bougies={SEMAINES} champ={CHAMP_WEEKLY} />
            <div className="fx-bougies fx-m4-bougies">
              <svg className="fx-bougies-sens" data-en-cours="" data-absente="" focusable="false">
                <g className="fx-bougie">
                  <line />
                  <rect />
                </g>
              </svg>
            </div>
          </div>
        </div>
        <div className="fx-escalier-vue" data-vue="h1">
          {h1 ? (
            <p id={`${cle}-h1`} className="fx-escalier-ligne">
              <LigneDuBloc fort ligne={h1} {...texte} />
            </p>
          ) : null}
          <Tenue
            rejeu={tour}
            duree={DUREE}
            marge={MARGE}
            decritPar={`${cle}-weekly ${cle}-h1`}
            onAvance={avancer}
          >
            <div
              className="fx-m4-champ fx-escalier-champ"
              aria-hidden="true"
              style={hauteur(enPart(prixA(1), CHAMP.hauteur))}
            >
              <Lueur />
              <MarcheLue traits={TRAITS} large={CHAMP.largeur} haut={CHAMP.hauteur} />
              <Main />
            </div>
          </Tenue>
        </div>
      </div>
      {lignes.slice(2).map((ligne, i) => (
        <p key={i} className="fx-escalier-ligne">
          <LigneDuBloc fort ligne={ligne} {...texte} />
        </p>
      ))}
    </SurfaceSchema>
  );
}
