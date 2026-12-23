'use client';

import { useId, useState } from 'react';

import { COPY as T } from '@/lib/pedagogie/copy';
import {
  BOUGIES,
  CORPS,
  HAUT,
  LARGE,
  NIVEAU,
  ORIGINE,
  VUES,
  debutDe,
  enPc,
  sens,
  xDe,
  yDe,
  type Vue,
} from '@/lib/pedagogie/gravure/rayon-ou-ligne';

import { SchemaEnConstruction, SurfaceSchema, type SchemaProps } from './commun';
import { teteEtSuite } from './ligne-du-bloc';
import { Phrases } from './prop-firms-commun';
import { ChoixDeVue, useScriptPret } from './vues';

/**
 * Schema `rayon-ou-ligne` (module 2, the card « rayon horizontal et favoris »): the same small chart of candles, the same
 * level, two tools. « Ligne horizontale »: it crosses everything, even the left, where older candles fall through it.
 * « Rayon horizontal »: it starts at the high that justifies it (a ring) and runs to the right. The level is drawn in two
 * pieces, the left one and the rest: once the script runs, the same pieces stay under the hand, so switching to the ray
 * empties the left toward its point (a short slide, none under reduced motion). The candles take the colours of the market
 * (`.fx-bougies`, as on TradingView). The block names the two tools, and says no number: the drawing draws none.
 */
const NOMS: Readonly<Record<Vue, string>> = {
  ligne: T['schema.rayon-ou-ligne.vue.ligne'],
  rayon: T['schema.rayon-ou-ligne.vue.rayon'],
};

/** One line per tool, named as its button, without any number: anything else is not this drawing's story. */
export function lignesJustes(lignes: readonly string[]): boolean {
  if (lignes.length !== VUES.length) return false;
  return VUES.every((vue, i) => {
    const { tete, suite } = teteEtSuite(lignes[i] ?? '');
    return tete === NOMS[vue] && suite.length > 0 && !/\d/u.test(suite);
  });
}

const pc = (v: number) => `${v}%`;
const POINT = enPc(xDe(ORIGINE), LARGE);
const LIGNE = enPc(yDe(NIVEAU), HAUT);

function Dessin({ vue }: { vue: Vue }) {
  return (
    <div className="fx-rayon-dessin" data-vue={vue} aria-hidden="true">
      <svg className="fx-bougies" viewBox={`0 0 ${LARGE} ${HAUT}`} focusable="false">
        {BOUGIES.map((x, i) => {
          const [haut, bas] = [yDe(Math.max(x.ouvre, x.ferme)), yDe(Math.min(x.ouvre, x.ferme))];
          return (
            <g key={i} data-bougie={sens(x)} data-rang={i}>
              <line data-meche="" x1={xDe(i)} x2={xDe(i)} y1={yDe(x.haut)} y2={yDe(x.bas)} />
              <rect
                data-corps="plein"
                x={Number((xDe(i) - CORPS / 2).toFixed(3))}
                y={haut}
                width={CORPS}
                height={Math.max(1, Number((bas - haut).toFixed(3)))}
              />
            </g>
          );
        })}
      </svg>
      <span
        className="fx-rayon-trait"
        data-part="gauche"
        data-vide={vue === 'rayon' ? '' : undefined}
        style={{ top: pc(LIGNE), left: 0, width: pc(POINT) }}
      />
      <span
        className="fx-rayon-trait"
        data-part="droite"
        style={{ top: pc(LIGNE), left: pc(POINT), right: 0 }}
      />
      {vue === 'rayon' ? (
        <span className="fx-rayon-point" style={{ top: pc(LIGNE), left: pc(debutDe('rayon')) }} />
      ) : null}
    </div>
  );
}

/**
 * What the surface holds, for a page that runs its script (`pret`: the buttons and one drawing, the same pieces whichever
 * tool) or not (both drawings, one under the other). Pure: the state lives in `Schema`.
 */
export function Corps({
  lignes,
  videoId,
  onRevoir,
  cle,
  pret,
  vue,
  onChoix,
}: Pick<SchemaProps, 'lignes' | 'videoId' | 'onRevoir'> & {
  cle: string;
  pret: boolean;
  vue: Vue;
  onChoix: (vue: Vue) => void;
}) {
  const montrees = pret ? [vue] : VUES;
  return (
    <>
      {pret ? (
        <ChoixDeVue
          vues={VUES}
          noms={NOMS}
          choisie={vue}
          onChoix={onChoix}
          libelle={T['schema.rayon-ou-ligne.vues']}
        />
      ) : null}
      {montrees.map((v) => (
        <div key={pret ? 'seule' : v} className="fx-rayon-vue">
          {pret ? null : (
            <p className="fx-rayon-nom" aria-hidden="true">
              {NOMS[v]}
            </p>
          )}
          <Dessin vue={v} />
          {v === 'rayon' ? (
            <ul className="fx-rayon-legende" aria-hidden="true">
              <li>{T['schema.rayon-ou-ligne.legende.point']}</li>
            </ul>
          ) : null}
        </div>
      ))}
      <Phrases id={`${cle}-phrases`} lignes={lignes} videoId={videoId} onRevoir={onRevoir} />
    </>
  );
}

export function Schema(props: SchemaProps) {
  const { id, lignes, videoId, onRevoir } = props;
  const cle = useId();
  const pret = useScriptPret();
  const [vue, setVue] = useState<Vue>('ligne');
  if (!lignesJustes(lignes)) return <SchemaEnConstruction {...props} />;
  return (
    <SurfaceSchema id={id} className="fx-rayon" titre={T['schema.rayon-ou-ligne.titre']}>
      <Corps
        lignes={lignes}
        videoId={videoId}
        onRevoir={onRevoir}
        cle={cle}
        pret={pret}
        vue={vue}
        onChoix={setVue}
      />
    </SurfaceSchema>
  );
}
