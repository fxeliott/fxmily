'use client';

import { useCallback, useId, useRef, useState, type CSSProperties } from 'react';

import { COPY as T } from '@/lib/pedagogie/copy';
import { placeDe, sens } from '@/lib/pedagogie/gravure/b-carte5-bougie';
import { enPart } from '@/lib/pedagogie/gravure/m4a-marche';
import {
  bougieA,
  CHAMP,
  connu,
  ORDRE,
  PRIX,
  prixA,
  trace,
  X,
  type Prix,
} from '@/lib/pedagogie/gravure/une-bougie';

import {
  SchemaEnConstruction,
  SurfaceSchema,
  useMouvementPermis,
  type SchemaProps,
} from './commun';
import { teteEtSuite } from './ligne-du-bloc';
import { boite, Main, poserBougie, useCle } from './m4a-marche';
import { Phrases } from './prop-firms-commun';
import { Tenue, type Avance } from './tenue';

/**
 * Schema `une-bougie` (module 2, its first card). The member holds one hour: on the left the price walks, on the right the
 * candle is made. Each of the four prices it keeps has its thread, from the moment it is met to its place on the candle, and
 * its name, the head of its line in the block. In play a price not met yet is faint ; at rest, on paper, without a script
 * and under reduced motion the hour is over: the four are there. The drawing is hidden from a screen reader, which reads
 * the four lines.
 */
const MARGE = 0.04;
const WALK = boite(100, 100);

/** The four names, in the order of the hour ; null when the block does not say four things by their name. */
function nomsDe(lignes: readonly string[]): string[] | null {
  const tetes = lignes.map((l) => teteEtSuite(l).tete);
  return tetes.length === ORDRE.length && tetes.every(Boolean) ? tetes : null;
}

export function Schema(props: SchemaProps) {
  const { id, lignes, videoId, onRevoir } = props;
  const noms = nomsDe(lignes);
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  const cle = useId();
  const jour = useCle('une-bougie');
  const scene = useRef<HTMLDivElement>(null);

  const avancer = useCallback<Avance>((t) => {
    const el = scene.current;
    if (!el) return;
    const b = bougieA(t);
    el.style.setProperty('--fx-main-x', enPart(t, 1));
    el.style.setProperty('--fx-main-y', enPart(prixA(t), 100));
    el.querySelector('[data-trait="marche"]')?.setAttribute('d', trace(t));
    const bougie = el.querySelector('.fx-une-bougie svg');
    bougie?.setAttribute('data-bougie', sens(b));
    const corps = bougie?.querySelector('.fx-bougie');
    if (corps) poserBougie(corps, b, CHAMP);
    el.querySelectorAll<HTMLElement>('[data-prix]').forEach((p) =>
      p.toggleAttribute('data-a-venir', !connu(p.dataset['prix'] as Prix, t)),
    );
  }, []);

  if (!noms) return <SchemaEnConstruction {...props} />;
  const entiere = bougieA(1);
  const { meche, corps } = placeDe(entiere, CHAMP);
  return (
    <SurfaceSchema
      id={id}
      className="fx-une"
      consigne={T['schema.tenue.consigne']}
      onRejouer={permis ? () => setTour((x) => x + 1) : undefined}
    >
      <div
        ref={scene}
        className="fx-une-scene"
        style={
          { '--fx-main-x': '100%', '--fx-main-y': enPart(PRIX.cloture.y, 100) } as CSSProperties
        }
      >
        <Tenue
          rejeu={tour}
          duree={5200}
          marge={MARGE}
          decritPar={`${cle}-phrases`}
          onAvance={avancer}
        >
          <div className="fx-une-marche" aria-hidden="true">
            {ORDRE.map((k) => (
              <span
                key={k}
                className="fx-une-fil"
                data-prix={k}
                style={{ left: enPart(PRIX[k].t, 1), top: enPart(PRIX[k].y, 100) }}
              />
            ))}
            <svg {...WALK}>
              <path data-trait="marche" d={trace(1)} />
            </svg>
            <Main />
          </div>
        </Tenue>
        <div className="fx-une-bougie fx-bougies" aria-hidden="true">
          {ORDRE.map((k) => (
            <span
              key={k}
              className="fx-une-fil"
              data-prix={k}
              style={{ left: 0, top: enPart(PRIX[k].y, 100), width: enPart(X, 100) }}
            />
          ))}
          <svg
            className="fx-bougies-sens"
            data-bougie={sens(entiere)}
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <linearGradient id={jour} x1="0" x2="0" y1="0" y2="1">
                <stop data-jour="haut" offset="0" />
                <stop data-jour="bas" offset="1" />
              </linearGradient>
            </defs>
            <g className="fx-bougie">
              <line {...meche} />
              <rect {...corps} style={{ fill: `url("#${jour}")` }} />
            </g>
          </svg>
          {ORDRE.map((k, i) => (
            <span
              key={k}
              className="fx-une-mot"
              data-prix={k}
              style={{ top: enPart(PRIX[k].y, 100) }}
            >
              {noms[i]}
            </span>
          ))}
        </div>
      </div>
      <Phrases id={`${cle}-phrases`} lignes={lignes} videoId={videoId} onRevoir={onRevoir} />
    </SurfaceSchema>
  );
}
