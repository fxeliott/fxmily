'use client';

import { useId, useState } from 'react';

import { Enligne, type Revoir } from '../bloc-texte';
import { SurfaceSchema, useMouvementPermis, type SchemaProps } from './commun';
import {
  Lueur,
  Main,
  MARGE,
  Marche,
  boite,
  hauteur,
  poserHauteur,
  seLit,
  tenirMarche,
} from './m4a-marche';
import { Tenue, type Avance } from './tenue';
import { COPY as T } from '@/lib/pedagogie/copy';
import { enPart, serre } from '@/lib/pedagogie/gravure/m4a-marche';
import {
  BOUGIES,
  CHAMP,
  CORPS,
  COURANTS,
  FINS,
  SOUFFLE,
  air,
  hauteurDuSouffle,
} from '@/lib/pedagogie/gravure/respiration-du-marche';

/**
 * Module 4, the breath of the market. Above, the breath, its words in ink: streams of air that run down to a thread while he blows,
 * and open again while he takes air back. Below, on the same time, the market: one push, its pull-back, one more push.
 * The push ends where the air ends ; the pull-back lasts as long as the air comes back ; the last push is left with some
 * air, for nobody knows when it ends. Under his hand the mark goes down with the air, its light with it: it breathes.
 * The first line of the block is the breath, the second one the market ; three words each, one to a phase.
 */
/** A line cut at its commas, its full stop off. */
export const phases = (ligne: string) =>
  ligne
    .replace(/\.\s*$/, '')
    .split(/,\s+/)
    .filter(Boolean);

const DUREE = 4800;
/** When each phase starts. */
const DEBUTS = [0, ...FINS];
/** When the second word and the third one start to come. */
const VENUES = [0.36, 0.61] as const;
const BOITE = boite(SOUFFLE.largeur, SOUFFLE.hauteur);
const ou = (t: number) => enPart(hauteurDuSouffle(t), SOUFFLE.hauteur);

const suivre: Avance = (t, racine) => {
  racine.style.setProperty('--fx-souffle-air', air(t).toFixed(3));
  for (const mots of racine.querySelectorAll<HTMLElement>('.fx-souffle-mots'))
    VENUES.forEach((depuis, k) =>
      mots.style.setProperty(`--fx-souffle-mot-${k + 1}`, serre((t - depuis) * 10).toFixed(4)),
    );
  poserHauteur(racine, ou(t));
  tenirMarche(racine, BOUGIES, CHAMP, t);
};

function Mots({
  ligne,
  rang,
  videoId,
  onRevoir,
}: {
  ligne: string;
  rang: 'souffle' | 'marche';
  videoId: string | null;
  onRevoir?: Revoir | undefined;
}) {
  const mots = phases(ligne);
  if (mots.length !== DEBUTS.length)
    return (
      <p className="fx-souffle-ligne" onPointerDown={seLit}>
        <Enligne texte={ligne} videoId={videoId} onRevoir={onRevoir} />
      </p>
    );
  return (
    <ol className="fx-souffle-mots fx-sans-main" data-rang={rang} onPointerDown={seLit}>
      {mots.map((mot, k) => (
        <li key={k} data-phase={k}>
          <Enligne texte={mot} videoId={videoId} onRevoir={onRevoir} />
        </li>
      ))}
    </ol>
  );
}

export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  const cle = useId();
  const texte = { videoId, onRevoir };
  return (
    <SurfaceSchema
      id={id}
      className="fx-souffle"
      consigne={T['schema.tenue.consigne']}
      onRejouer={permis ? () => setTour((n) => n + 1) : undefined}
    >
      <Tenue rejeu={tour} duree={DUREE} marge={MARGE} decritPar={cle} onAvance={suivre}>
        <div id={cle} className="fx-souffle-scene">
          {lignes[0] ? <Mots ligne={lignes[0]} rang="souffle" {...texte} /> : null}
          <div className="fx-m4-champ fx-souffle-champ" aria-hidden="true" style={hauteur(ou(1))}>
            <Lueur halo={false} />
            <div className="fx-souffle-air fx-sans-main" data-part="a-venir">
              <svg {...BOITE}>
                <path data-courant="0" d={COURANTS[0]} />
              </svg>
            </div>
            <div className="fx-souffle-air" data-part="corps">
              <svg {...BOITE}>
                <defs className="fx-sans-main">
                  <linearGradient id={`${cle}-air`} x1="0" x2="0" y1="0" y2="1">
                    <stop data-arret="haut" offset="0" />
                    <stop data-arret="bas" offset="1" />
                  </linearGradient>
                </defs>
                <g className="fx-sans-main">
                  <path data-corps="" d={CORPS} style={{ fill: `url("#${cle}-air")` }} />
                  {COURANTS.slice(1).map((d, k) => (
                    <path key={k} data-courant={k + 1} d={d} />
                  ))}
                </g>
              </svg>
            </div>
            <div className="fx-souffle-air" data-part="fil">
              <svg className="fx-sans-main" {...BOITE}>
                <path data-courant="0" d={COURANTS[0]} />
              </svg>
            </div>
            <span className="fx-souffle-repere">
              <span className="fx-main-halo" />
              <Main />
            </span>
            <div className="fx-souffle-marche fx-sans-main">
              <Marche bougies={BOUGIES} champ={CHAMP} />
            </div>
          </div>
          {lignes[1] ? <Mots ligne={lignes[1]} rang="marche" {...texte} /> : null}
        </div>
      </Tenue>
      {lignes.slice(2).map((ligne, i) => (
        <p key={i} className="fx-souffle-ligne">
          <Enligne texte={ligne} {...texte} />
        </p>
      ))}
    </SurfaceSchema>
  );
}
