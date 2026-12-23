'use client';

import { useId, useState } from 'react';

import { COPY as T } from '@/lib/pedagogie/copy';
import {
  LONGUEUR,
  RSI_LIBELLE,
  SURACHAT,
  SURVENTE,
  VUES,
  dessinDe,
  xDe,
  yRsi,
  type Vue,
} from '@/lib/pedagogie/gravure/rsi-divergence';
import { remplir } from '@/lib/pedagogie/simulateur-lecture';

import { SchemaEnConstruction, SurfaceSchema, type SchemaProps } from './commun';
import { teteEtSuite } from './ligne-du-bloc';
import { Phrases } from './prop-firms-commun';
import { ChoixDeVue, useScriptPret } from './vues';

/**
 * Schema `rsi-divergence` (module 2, the card « le RSI, surachat et survente »): the price on top, its RSI under it, on
 * the same axis of time, with the lines 70 and 30. Two views. « Surachat »: in a solid rise the RSI stays above 70 while
 * the price goes on climbing, and the run is a band across both panes. « Divergence »: the price makes a lower low, the
 * RSI a higher low ; a thin line joins the two lows on top, another at the bottom, and they go opposite ways.
 *
 * The RSI is computed on the drawn closes (gravure/rsi-divergence.ts), never drawn by hand ; the block says the numbers
 * the drawing draws, or the drawing stands aside. The drawing is hidden from a screen reader, which reads the sentences.
 */
const NOMS: Readonly<Record<Vue, string>> = {
  surachat: T['schema.rsi-divergence.vue.surachat'],
  divergence: T['schema.rsi-divergence.vue.divergence'],
};

const nombres = (s: string) =>
  [...s.matchAll(/\d+(?:,\d+)?/gu)].map((m) => Number(m[0].replace(',', '.')));

/** The numbers a view draws, in the order its sentence says them. */
function nombresDe(vue: Vue): number[] {
  const d = dessinDe(vue);
  if (vue === 'surachat') return [SURACHAT, d.suite ? d.suite.fin - d.suite.debut + 1 : -1];
  return (d.creux ?? []).map((c) => Math.round(c.rsi));
}

/** One line per view, named as its button, saying the very numbers drawn: anything else is not this drawing's story. */
export function lignesJustes(lignes: readonly string[]): boolean {
  if (lignes.length !== VUES.length) return false;
  return VUES.every((vue, i) => {
    const { tete, suite } = teteEtSuite(lignes[i] ?? '');
    const lus = nombres(suite);
    const dessines = nombresDe(vue);
    return (
      tete === NOMS[vue] && lus.length === dessines.length && lus.every((v, k) => v === dessines[k])
    );
  });
}

const pc = (v: number) => `${v}%`;

function Dessin({ vue }: { vue: Vue }) {
  const d = dessinDe(vue);
  const n = d.prix.length;
  const [a, b] = d.creux ?? [];
  return (
    <div className="fx-rsi-dessin" data-vue={vue} aria-hidden="true">
      {d.suite ? (
        <span
          className="fx-rsi-suite"
          style={{
            left: pc(xDe(d.suite.debut, n)),
            width: pc(Number((xDe(d.suite.fin, n) - xDe(d.suite.debut, n)).toFixed(3))),
          }}
        />
      ) : null}
      {[SURACHAT, SURVENTE].map((niveau) => (
        <span key={niveau} className="fx-rsi-niveau" style={{ top: pc(yRsi(niveau)) }}>
          <span className="fx-rsi-echelle">{niveau}</span>
        </span>
      ))}
      <svg className="fx-rsi-fils" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path data-fil="prix" d={d.lignePrix} />
        <path data-fil="rsi" d={d.ligneRsi} />
        {a && b ? (
          <>
            <path data-fil="creux-prix" d={`M${a.x} ${a.yPrix}L${b.x} ${b.yPrix}`} />
            <path data-fil="creux-rsi" d={`M${a.x} ${a.yRsi}L${b.x} ${b.yRsi}`} />
          </>
        ) : null}
      </svg>
      {a && b
        ? [a, b].flatMap((c, i) => [
            <span
              key={`p${i}`}
              className="fx-rsi-creux"
              data-creux="prix"
              style={{ left: pc(c.x), top: pc(c.yPrix) }}
            />,
            <span
              key={`r${i}`}
              className="fx-rsi-creux"
              data-creux="rsi"
              style={{ left: pc(c.x), top: pc(c.yRsi) }}
            />,
          ])
        : null}
      <span className="fx-rsi-mot" data-mot="prix">
        {T['schema.rsi-divergence.prix']}
      </span>
      <span className="fx-rsi-mot" data-mot="rsi" style={{ top: pc(RSI_LIBELLE) }}>
        {remplir(T['schema.rsi-divergence.rsi'], { n: LONGUEUR })}
      </span>
    </div>
  );
}

function Legende({ vue }: { vue: Vue }) {
  return (
    <ul className="fx-rsi-legende" aria-hidden="true">
      {vue === 'surachat' ? (
        <li data-forme="bande">
          {remplir(T['schema.rsi-divergence.legende.suite'], { seuil: SURACHAT })}
        </li>
      ) : (
        <>
          <li data-forme="descend">{T['schema.rsi-divergence.legende.prix']}</li>
          <li data-forme="monte">{T['schema.rsi-divergence.legende.rsi']}</li>
        </>
      )}
    </ul>
  );
}

/**
 * What the surface holds, for a page that runs its script (`pret`: the buttons and one view) or not (every view, one under
 * the other). Pure: the state lives in `Schema`.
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
          libelle={T['schema.rsi-divergence.vues']}
        />
      ) : null}
      {montrees.map((v) => (
        <div key={pret ? 'seule' : v} className="fx-rsi-vue">
          {pret ? null : (
            <p className="fx-rsi-nom" aria-hidden="true">
              {NOMS[v]}
            </p>
          )}
          <Dessin vue={v} />
          <Legende vue={v} />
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
  const [vue, setVue] = useState<Vue>('surachat');
  if (!lignesJustes(lignes)) return <SchemaEnConstruction {...props} />;
  return (
    <SurfaceSchema id={id} className="fx-rsi" titre={T['schema.rsi-divergence.titre']}>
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
