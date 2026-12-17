'use client';

import { useId, useState, type CSSProperties } from 'react';

import { Bougies } from './bougies-pleines';
import { SurfaceSchema, useMouvementPermis, type SchemaProps } from './commun';
import { LigneDuBloc, teteEtSuite } from './ligne-du-bloc';
import { Lueur, Main } from './m4a-marche';
import { Tenue, type Avance } from './tenue';
import { COPY as T } from '@/lib/pedagogie/copy';
import { BAS, BORD, BOUGIES, CHAMP, prixA } from '@/lib/pedagogie/gravure/alerte-sur-ta-zone';
import { enPart, faite } from '@/lib/pedagogie/gravure/m4a-marche';

/**
 * Schema `alerte-sur-ta-zone` (module 2, an alert on your zone). Time is the idea: the member holds it, the price comes down
 * to his zone, and the alert, posed on the one edge it meets first, lights up from where it was crossed. A zone is a band, an
 * alert is a price: the band is his zone, the line on its top edge his alert. The drawing ends there: an alert is not an
 * entry, so nothing is bought, and what the price does next is not told. Before he holds it the way down is there, barely:
 * a candle is born under the round that carries the price, never beside it.
 */
const MARGE = 0.06;
const suivreLePrix: Avance = (t, racine) => {
  racine.style.setProperty('--fx-main-y', enPart(prixA(t), 100));
  // The market does not hear the hand (the sheet): only a candle that is born is written again, one or two at each step.
  for (const e of racine.querySelectorAll<SVGGElement>('.fx-alerte-marche .fx-bougie')) {
    const p = String(Number(faite(BOUGIES, Number(e.style.getPropertyValue('--k')), t).toFixed(3)));
    if (e.style.getPropertyValue('--p') !== p) e.style.setProperty('--p', p);
  }
};
const PLACE = {
  '--fx-alerte-marge': enPart(MARGE, 1),
  '--fx-alerte-bord': enPart(BORD, 100),
  '--fx-alerte-h': enPart(BAS - BORD, 100),
  '--fx-alerte-n': BOUGIES.length,
} as CSSProperties;

export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  const cle = useId();
  const [zone = '', alerte = ''] = lignes.map((l) => teteEtSuite(l).tete);
  return (
    <SurfaceSchema
      id={id}
      className="fx-alerte"
      consigne={T['schema.tenue.consigne']}
      onRejouer={permis ? () => setTour((t) => t + 1) : undefined}
    >
      <div className="fx-alerte-plan">
        <div className="fx-alerte-lignes" id={cle}>
          {lignes.map((ligne, i) => (
            <p key={i}>
              <LigneDuBloc ligne={ligne} videoId={videoId} onRevoir={onRevoir} />
            </p>
          ))}
        </div>
        <Tenue rejeu={tour} marge={MARGE} decritPar={cle} onAvance={suivreLePrix}>
          <div className="fx-alerte-champ" style={PLACE} aria-hidden="true">
            <span className="fx-alerte-zone" />
            <Lueur />
            <span className="fx-alerte-niveau" />
            <span className="fx-alerte-sonne" />
            <div className="fx-bougies fx-alerte-avenir">
              <Bougies bougies={BOUGIES} champ={CHAMP} eteintes />
            </div>
            <div className="fx-bougies fx-alerte-marche">
              <Bougies
                bougies={BOUGIES}
                champ={CHAMP}
                styleDe={(rang) => ({ '--k': rang }) as CSSProperties}
              />
            </div>
            <span className="fx-main-pose fx-alerte-pose" />
            <Main />
            <span className="fx-alerte-mot" data-mot="zone">
              {zone}
            </span>
            <span className="fx-alerte-mot" data-mot="alerte">
              {alerte}
            </span>
          </div>
        </Tenue>
      </div>
    </SurfaceSchema>
  );
}
