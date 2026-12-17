'use client';

import { memo, useId, useState, type CSSProperties } from 'react';

import { COPY as T } from '@/lib/pedagogie/copy';
import {
  DE,
  DERNIER,
  HAUT,
  JOURS,
  LARGE,
  REGLES,
  JOURNEES,
  calmes,
  compteurs,
  estProfitable,
  fil,
  plafond,
  tenu,
} from '@/lib/pedagogie/gravure/calendrier-trente-jours';
import { souple } from '@/lib/pedagogie/gravure/souple';

import {
  SchemaEnConstruction,
  SurfaceSchema,
  useMouvementPermis,
  type SchemaProps,
} from './commun';
import { teteEtSuite } from './ligne-du-bloc';
import { Main, boite } from './m4a-marche';
import { Phrases, marger } from './prop-firms-commun';
import { Tenue, type Avance } from './tenue';

/**
 * Schema `calendrier-trente-jours`: four counters on one thread of thirty pearls, one a day. A day with a closed trade lifts
 * the thread to the height of its result, under its level for a loss: one pearl a day, never a stem. Two threads of ink face
 * each other: the floor a day must reach to be profitable, and the ceiling no day may pass ; that one is a share of the whole
 * gain, so it moves under the hand. A day is full only between the two. After the last closed trade the thread is flat, and
 * the days that pass go pale, one by one, to the closing.
 *
 * Every word is the block's ; the drawing is hidden from a screen reader, which reads the sentences.
 */
const MARGE = DE / LARGE;

/** The four heads, when the numbers of the sentences are the ones the drawing is built on ; null otherwise. */
function motsDe(lignes: readonly string[]): string[] | null {
  const coupes = lignes.map((l) => teteEtSuite(l));
  if (coupes.length !== 4 || coupes.some((c) => !c.tete)) return null;
  const dit = (i: number, r: RegExp) => Number(r.exec(coupes[i]!.suite)?.[1] ?? NaN);
  const juste =
    dit(0, /au moins (\d+) jours/u) === REGLES.joursTrades &&
    dit(1, /plus (\d+)/u) === REGLES.profitable &&
    dit(2, /(\d+)\s*%/u) === REGLES.constance &&
    dit(3, /(\d+) jours sans/u) === REGLES.inactivite;
  return juste ? coupes.map((c) => c.tete) : null;
}

const CALMES = calmes();
/** The thread from its first pearl. */
const trace = (t: number) => souple(fil(t).slice(1));
const REPOS = trace(1);
const CHAMP = {
  ...marger(MARGE),
  '--fx-pf-jours': JOURS,
  '--fx-pf-dernier': DERNIER,
} as CSSProperties;

const Scene = memo(function Scene({ mots }: { mots: readonly string[] }) {
  return (
    <div className="fx-pf-scene" data-scene="calendrier" aria-hidden="true" style={CHAMP}>
      <span className="fx-pf-niveau" data-niveau="plafond" />
      <span className="fx-pf-niveau" data-niveau="seuil" />
      <span className="fx-pf-rang">
        <svg {...boite(LARGE, HAUT)}>
          <path data-trait="fil" d={REPOS} />
          <path data-trait="calmes" d={CALMES} />
        </svg>
      </span>
      <span className="fx-pf-cloture" />
      {JOURNEES.map(({ jour, resultat }) => (
        <span
          key={jour}
          className="fx-pf-jour"
          data-profitable={estProfitable(resultat) ? '' : undefined}
          style={{ '--fx-pf-j': jour, '--fx-pf-r': resultat } as CSSProperties}
        />
      ))}
      {['trades', 'profitable', 'constance', 'inactivite'].map((nom, i) => (
        <span key={nom} className="fx-pf-mot" data-mot={nom}>
          {mots[i]}
        </span>
      ))}
      <span className="fx-main-halo" />
      <Main />
    </div>
  );
});

const avancer: Avance = (t, racine) => {
  racine.querySelector('[data-trait="fil"]')?.setAttribute('d', trace(t));
  racine.style.setProperty('--fx-pf-tenu', tenu(t).toFixed(4));
  racine.style.setProperty('--fx-pf-plafond', plafond(t).toFixed(4));
  compteurs(t).forEach((v, i) => racine.style.setProperty(`--fx-pf-c${i}`, v.toFixed(3)));
};
/** What the sheet cannot compute, whole: the drawing at rest. */
const ENTIER = plafond(1);

export function Schema(props: SchemaProps) {
  const { id, lignes, videoId, onRevoir } = props;
  const mots = motsDe(lignes);
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  const cle = useId();
  if (!mots) return <SchemaEnConstruction {...props} />;
  return (
    <SurfaceSchema
      id={id}
      className="fx-pf"
      consigne={T['schema.tenue.consigne']}
      onRejouer={permis ? () => setTour((t) => t + 1) : undefined}
    >
      <div style={{ '--fx-pf-plafond-entier': ENTIER } as CSSProperties}>
        <Tenue
          rejeu={tour}
          duree={4200}
          marge={MARGE}
          decritPar={`${cle}-phrases`}
          onAvance={avancer}
        >
          <Scene mots={mots} />
        </Tenue>
      </div>
      <Phrases id={`${cle}-phrases`} lignes={lignes} videoId={videoId} onRevoir={onRevoir} />
    </SurfaceSchema>
  );
}
