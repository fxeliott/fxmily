'use client';

import { Fragment, useId, useState, type CSSProperties } from 'react';

import { COPY as T } from '@/lib/pedagogie/copy';
import {
  BANQUE,
  BOUGIES,
  DEMI,
  DEPARTS,
  LONGUEUR,
  MARCHAND,
  MARGE,
  PAS,
  ZONE_A,
  ZONE_B,
  lumiere,
  prix,
  routeDe,
  type Zone,
} from '@/lib/pedagogie/gravure/route-des-pommes';
import { TOUT, xDe, yDe } from '@/lib/pedagogie/gravure/m25b-marche';

import { SurfaceSchema, useMouvementPermis, type SchemaProps } from './commun';
import { LigneDuBloc, teteEtSuite } from './ligne-du-bloc';
import { Lueur, Main, boite } from './m4a-marche';
import { Marche, former, partDe, sansPoint } from './m25b-marche';
import { Tenue, type Avance } from './tenue';

/**
 * Module 4, « les pommes à trois euros »: the road becomes the price. A road of ink goes from the seller to the bank, and
 * leaves the same seller again the next day ; under the hand, on that very line, the candles of a market. So each zone has
 * two names: the one of the story on the left, the one of the chart on the right. The zones are the market's: in ink, and
 * lit only where the price is. The second road goes out before the bank: what the price does there is not drawn. Its words
 * are pieces of the block's own lines.
 */
const bande = (zone: Zone): CSSProperties => ({
  top: partDe(yDe(zone.haut)),
  height: partDe(zone.haut - zone.bas),
});
const X_BANQUE = DEPARTS[0] + LONGUEUR;
const LIEUX = [
  ['marchand', DEPARTS[0], MARCHAND],
  ['banque', X_BANQUE, BANQUE],
  ['marchand', DEPARTS[1], MARCHAND],
] as const;
const marcher: Avance = (t, racine) => {
  const x = xDe(t, MARGE);
  racine.style.setProperty('--fx-main-y', partDe(prix(x)));
  racine.style.setProperty('--fx-pommes-a', lumiere(ZONE_A, x).toFixed(3));
  racine.style.setProperty('--fx-pommes-b', lumiere(ZONE_B, x).toFixed(3));
  former(racine.querySelector('.fx-m25b-marche'), BOUGIES, PAS, x);
};

/** « le marchand à 3 euros »: its price stays in one piece. */
function Lieu({ nom, texte, x }: { nom: string; texte: string; x?: number }) {
  const i = texte.search(/ à \d/);
  return (
    <span
      className="fx-pommes-mot"
      data-mot={nom}
      style={x === undefined ? undefined : { left: partDe(x) }}
    >
      {i < 0 ? (
        texte
      ) : (
        <Fragment>
          {texte.slice(0, i)} <span className="fx-pommes-prix">{texte.slice(i + 1)}</span>
        </Fragment>
      )}
    </span>
  );
}

export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  const cle = useId();
  const lieux = sansPoint(teteEtSuite(lignes[0] ?? '').suite).split(', puis ');
  const zones = (lignes[1] ?? '').match(/zone [A-Z]/g) ?? [];
  return (
    <SurfaceSchema
      id={id}
      className="fx-pommes"
      consigne={T['schema.tenue.consigne']}
      onRejouer={permis ? () => setTour((t) => t + 1) : undefined}
    >
      <Tenue
        rejeu={tour}
        duree={4600}
        marge={MARGE / TOUT}
        decritPar={lignes.map((_, i) => `${cle}-${i}`).join(' ')}
        onAvance={marcher}
      >
        <div
          className="fx-m25b-dessin fx-pommes-dessin"
          aria-hidden="true"
          style={
            {
              '--fx-m25b-marge': `${MARGE}%`,
              '--fx-main-fin': partDe(prix(TOUT)),
            } as CSSProperties
          }
        >
          <span className="fx-pommes-zone" data-zone="a" style={bande(ZONE_A)} />
          <span className="fx-pommes-zone" data-zone="b" style={bande(ZONE_B)} />
          <Lueur />
          {(['toute', 'devant'] as const).map((sorte) => (
            <span key={sorte} className="fx-pommes-route" data-route={sorte}>
              <svg className="fx-sans-main" {...boite(TOUT, TOUT)}>
                {DEPARTS.map((depart) => (
                  <path key={depart} d={routeDe(depart)} />
                ))}
              </svg>
            </span>
          ))}
          <div className="fx-sans-main" data-groupe="">
            <Marche bougies={BOUGIES} demi={DEMI} />
            {LIEUX.map(([lieu, x, p]) => (
              <span
                key={x}
                className="fx-pommes-point"
                data-lieu={lieu}
                style={{ left: partDe(x), top: partDe(yDe(p)) }}
              />
            ))}
          </div>
          <Main />
          <div className="fx-sans-main" data-groupe="">
            {lieux[0] ? <Lieu nom="marchand" texte={lieux[0]} x={DEPARTS[0]} /> : null}
            {zones[0] ? <Lieu nom="zone-a" texte={zones[0]} /> : null}
            {lieux[1] ? <Lieu nom="banque" texte={lieux[1]} x={X_BANQUE} /> : null}
            {zones[1] ? <Lieu nom="zone-b" texte={zones[1]} /> : null}
          </div>
        </div>
      </Tenue>
      <div className="fx-m25b-phrases">
        {lignes.map((ligne, i) => (
          <p key={i} id={`${cle}-${i}`} className="fx-m25b-phrase">
            <LigneDuBloc ligne={ligne} videoId={videoId} onRevoir={onRevoir} />
          </p>
        ))}
      </div>
    </SurfaceSchema>
  );
}
