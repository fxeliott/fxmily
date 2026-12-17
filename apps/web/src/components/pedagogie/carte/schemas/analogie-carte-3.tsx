'use client';

import { useId, useState, type CSSProperties } from 'react';

import { COPY, COPY as T } from '@/lib/pedagogie/copy';
import {
  deuxChemins,
  HAUTEUR,
  hauteurA,
  PRODUIT,
  SOMMET,
  VENDRE,
} from '@/lib/pedagogie/gravure/a-carte3-deux-chemins';
import type { Point } from '@/lib/pedagogie/lumiere';

import { BoutonSecondaire, useMouvementPermis, type SchemaProps } from './commun';
import { IconeRejouer } from './la-chaine-du-besoin';
import { Tenue, type Avance } from './tenue';

/**
 * Card 3, the drawing inside the analogy of the two meetings. Its words are
 * written just above it: the drawing never repeats them, it shows what they make you imagine, two paths from the same
 * start on one line of time. "Ce trimestre" climbs for three months, then falls below its start over five years ; "un
 * meilleur produit" climbs slowly and keeps climbing: the sales follow the quality. No axis, no value, no logo, no
 * product image (a seductive detail next to a schema hurts).
 *
 * The member holds time: the rail under the drawing IS its line of time, its two words stand under it (three months and
 * five years are two moments, not a scale: nothing is graduated), and a beam falls from the path that leads to his hand.
 * The light tells which path that is: grey on the crest of the quick one, then, past the crossing, it goes out there and
 * gathers in blue under the patient one. Both paths are named as soon as they part: "ce trimestre" rides its path up to
 * its crest and stays above it, where it was all it would be ; "un meilleur produit" goes with his hand, on the side of
 * time not drawn yet, then above its path. At rest the drawing is whole, after five years, without beam nor halo.
 *
 * Geometry: a viewBox of 300 x 160 stretched to the box (preserveAspectRatio none, strokes that never scale). The HTML
 * marks and words sit at fractions of its height and width ; the box stops short of the rail by the reach of its handle,
 * so what he holds is above his finger.
 */
const K = 'schema.analogie-carte-3';

/** Where a path stands at this moment, in share of the height of the box. */
const niveau = (points: readonly Point[], t: number) => (hauteurA(points, t) / HAUTEUR).toFixed(4);
const suivreLesChemins: Avance = (t, racine) => {
  racine.style.setProperty('--fx-reunions-v', niveau(VENDRE, t));
  racine.style.setProperty('--fx-reunions-p', niveau(PRODUIT, t));
  // The name of the quick path never goes past its crest.
  racine.style.setProperty('--fx-reunions-nom', niveau(VENDRE, Math.min(t, SOMMET)));
};

export function Schema({ id }: SchemaProps) {
  const permis = useMouvementPermis();
  const [tour, setTour] = useState(0);
  const cle = useId();
  const g = deuxChemins();
  return (
    <figure className="fx-reunions" data-schema={id}>
      <figcaption className="fx-carte-schema-consigne fx-reunions-consigne">
        {T['schema.tenue.consigne']}
      </figcaption>
      <Tenue rejeu={tour} decritPar={`${cle}-dit`} onAvance={suivreLesChemins}>
        <div
          id={`${cle}-dit`}
          className="fx-reunions-dessin"
          role="img"
          aria-label={T[`${K}.description` as const]}
          style={{ '--fx-reunions-sommet': SOMMET } as CSSProperties}
        >
          <span className="fx-reunions-plan">
            <span className="fx-reunions-halo" />
            <span className="fx-reunions-fil" />
            <span className="fx-reunions-trace">
              <svg
                data-plan="lumiere"
                viewBox="0 0 300 160"
                preserveAspectRatio="none"
                aria-hidden="true"
                focusable="false"
              >
                <defs>
                  <radialGradient
                    id={`${cle}v`}
                    gradientUnits="userSpaceOnUse"
                    cx="0"
                    cy="0"
                    r="1"
                    gradientTransform="translate(40 38) scale(56 92)"
                  >
                    <stop data-arret="vendre-pres" offset="0" />
                    <stop data-arret="vendre-loin" offset="1" />
                  </radialGradient>
                  <linearGradient
                    id={`${cle}p`}
                    gradientUnits="userSpaceOnUse"
                    x1="300"
                    y1="20"
                    x2="240"
                    y2="150"
                  >
                    <stop data-arret="produit-pres" offset="0" />
                    <stop data-arret="produit-loin" offset="0.9" />
                  </linearGradient>
                </defs>
                <path data-trait="entre-vendre" d={g.entre} style={{ fill: `url(#${cle}v)` }} />
                <path data-trait="entre-produit" d={g.entre} style={{ fill: `url(#${cle}p)` }} />
              </svg>
              <svg
                viewBox="0 0 300 160"
                preserveAspectRatio="none"
                aria-hidden="true"
                focusable="false"
              >
                <path data-trait="vendre" d={g.vendre} />
              </svg>
              <svg
                data-plan="produit"
                viewBox="0 0 300 160"
                preserveAspectRatio="none"
                aria-hidden="true"
                focusable="false"
              >
                <path data-trait="produit" d={g.produit} />
              </svg>
            </span>
            <span className="fx-reunions-marques">
              <span className="fx-reunions-point" data-point="depart" />
              <span className="fx-reunions-point" data-point="sommet" />
              <span className="fx-reunions-point" data-point="fin-vendre" />
              <span className="fx-reunions-point" data-point="fin-produit" />
            </span>
          </span>
          <span className="fx-reunions-mot" data-mot="ventes">
            {T[`${K}.ventes` as const]}
          </span>
          <span className="fx-reunions-mot" data-mot="vendre">
            {T[`${K}.vendre` as const]}
          </span>
          <span className="fx-reunions-mot" data-mot="produit">
            {T[`${K}.produit` as const]}
          </span>
          <span className="fx-reunions-mot" data-mot="trois-mois">
            {T[`${K}.trois-mois` as const]}
          </span>
          <span className="fx-reunions-mot" data-mot="cinq-ans">
            {T[`${K}.cinq-ans` as const]}
          </span>
        </div>
      </Tenue>
      {permis ? (
        <div className="fx-carte-schema-pied" data-rejouer="">
          <BoutonSecondaire icone={<IconeRejouer />} onClick={() => setTour((n) => n + 1)}>
            {COPY['carte.schema.rejouer']}
          </BoutonSecondaire>
        </div>
      ) : null}
    </figure>
  );
}
