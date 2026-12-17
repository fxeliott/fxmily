'use client';

import { useId, useState } from 'react';

import { SurfaceSchema, useMouvementPermis, type SchemaProps } from './commun';
import { LigneDuBloc } from './ligne-du-bloc';
import { Main, Marche, hauteur, poserHauteur, tenirMarche } from './m4a-marche';
import { Tenue, type Avance } from './tenue';
import { COPY as T } from '@/lib/pedagogie/copy';
import { BOUGIES, CHAMP, TRAITS } from '@/lib/pedagogie/gravure/baisse-a-mesurer';
import { enPart, prixA } from '@/lib/pedagogie/gravure/m4a-marche';

/**
 * Module 4, a fictive fall to measure: candles, a scale on the right, and nothing measured. Every turn stands on a mark of the
 * scale. The hand goes along the fall and its light leaves the price for the scale, whose nearest marks light up: it reads
 * a level there, it draws no measure, and nothing of it is left at rest. What it has not reached stays there, faint, so he
 * can compare.
 */
const DUREE = 5200;
/** Wider on both sides than the other fields: the scale stands in the right one. */
export const MARGE_LARGE = 0.07;

const lire: Avance = (t, racine) => {
  poserHauteur(racine, enPart(prixA(BOUGIES, t), CHAMP.hauteur));
  tenirMarche(racine, BOUGIES, CHAMP, t);
};

function Echelle({ sorte }: { sorte: 'encre' | 'lue' }) {
  return (
    <span className="fx-mesurer-echelle fx-sans-main" data-echelle={sorte}>
      {TRAITS.map(({ y, long }) => (
        <span key={y} data-long={long ? '' : undefined} style={{ top: enPart(y, CHAMP.hauteur) }} />
      ))}
    </span>
  );
}

export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  const cle = useId();
  const texte = { videoId, onRevoir };
  const [titre, ...suite] = lignes;
  return (
    <SurfaceSchema
      id={id}
      className="fx-mesurer"
      consigne={T['schema.tenue.consigne']}
      onRejouer={permis ? () => setTour((n) => n + 1) : undefined}
    >
      <div id={cle} className="fx-mesurer-mots">
        {titre ? (
          <p className="fx-mesurer-ligne">
            <LigneDuBloc fort ligne={titre} {...texte} />
          </p>
        ) : null}
        {suite.map((ligne, i) => (
          <p key={i} className="fx-mesurer-ligne" data-ligne="echelle">
            <LigneDuBloc fort ligne={ligne} {...texte} />
          </p>
        ))}
      </div>
      <Tenue rejeu={tour} duree={DUREE} marge={MARGE_LARGE} decritPar={cle} onAvance={lire}>
        <div
          className="fx-m4-champ fx-mesurer-champ"
          aria-hidden="true"
          style={hauteur(enPart(prixA(BOUGIES, 1), CHAMP.hauteur))}
        >
          <span className="fx-main-halo" />
          <span className="fx-mesurer-lecture" />
          <Echelle sorte="encre" />
          <span className="fx-mesurer-lue">
            <Echelle sorte="lue" />
          </span>
          <Marche bougies={BOUGIES} champ={CHAMP} />
          <Main />
        </div>
      </Tenue>
    </SurfaceSchema>
  );
}
