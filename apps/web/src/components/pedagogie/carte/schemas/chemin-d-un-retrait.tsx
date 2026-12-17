'use client';

import { memo, useId, useState, type CSSProperties } from 'react';

import { COPY as T } from '@/lib/pedagogie/copy';
import {
  A,
  COMPTE,
  CYCLE,
  DE,
  GARDE,
  GARDEE,
  GARDEE_AVANT,
  HAUT,
  LARGE,
  MILIEU,
  MINIMUM,
  PART,
  PLAFOND,
  PORTE,
  TRAIT,
  VERSES,
  Y_JOUR,
  Y_PLANCHER,
  hauteurDuFlot,
} from '@/lib/pedagogie/gravure/chemin-d-un-retrait';
import { enPart } from '@/lib/pedagogie/gravure/m4a-marche';
import { aire, courbe } from '@/lib/pedagogie/lumiere';

import {
  SchemaEnConstruction,
  SurfaceSchema,
  useMouvementPermis,
  type SchemaProps,
} from './commun';
import { Phrases, finir, hauteurA } from './prop-firms-commun';
import { teteEtSuite } from './ligne-du-bloc';
import { Lueur, Main, boite, useCle } from './m4a-marche';
import { Tenue, type Avance } from './tenue';

/**
 * Schema `chemin-d-un-retrait`: what becomes of a gain. The account is a line over its floor, and the light between them is
 * its margin. It waits for the day of the cycle ; that day it comes down by what it asks for, and what it asks for stays
 * at the height of the day, as ten threads. The door closes in on them, from over (the largest request) and from under
 * (the smallest) ; the firm keeps one thread, the nine it pays turn from light to solid. The account goes on, closer to
 * the floor, and its light is thinner.
 *
 * Every word is the block's ; the drawing is hidden from a screen reader, which reads the sentences.
 */
const MARGE = DE / LARGE;

function motsDe(lignes: readonly string[]) {
  const tetes = lignes.map((l) => teteEtSuite(l).tete);
  const plancher = / du (\S+?)\.?$/u.exec(lignes[3] ?? '');
  const [cycle, porte, part, compte] = tetes;
  if (lignes.length !== 4 || !cycle || !porte || !part || !compte || !plancher?.[1]) return null;
  return { cycle, porte, part, compte, plancher: plancher[1] };
}
type Mots = NonNullable<ReturnType<typeof motsDe>>;

const DESCEND = { gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0 } as const;
const AVANCE = { gradientUnits: 'userSpaceOnUse', y1: 0, y2: 0 } as const;

const Scene = memo(function Scene({ mots }: { mots: Mots }) {
  const cle = useCle('pf');
  const url = (nom: string) => `url(#${cle}-${nom})`;
  return (
    <div
      className="fx-pf-scene"
      data-scene="chemin"
      aria-hidden="true"
      style={
        {
          ...finir(MARGE, COMPTE[COMPTE.length - 1]![1] / HAUT, Y_PLANCHER / HAUT),
          '--fx-pf-cycle': enPart(CYCLE, LARGE),
        } as CSSProperties
      }
    >
      <span className="fx-pf-lumiere" data-lumiere="marge">
        <svg {...boite(LARGE, HAUT)}>
          <defs>
            <linearGradient id={`${cle}-marge`} {...DESCEND} y1={Y_JOUR} y2={Y_PLANCHER}>
              <stop data-arret="vif" offset="0" />
              <stop data-arret="reste" offset="1" />
            </linearGradient>
          </defs>
          <path data-trait="aire" d={aire(COMPTE, Y_PLANCHER)} fill={url('marge')} />
        </svg>
      </span>
      <span
        className="fx-pf-niveau"
        data-niveau="plancher"
        style={{ top: enPart(Y_PLANCHER, HAUT) }}
      />
      <span className="fx-pf-avenir">
        <svg {...boite(LARGE, HAUT)}>
          <path data-trait="avenir" d={TRAIT} />
        </svg>
      </span>
      <span className="fx-pf-ruban">
        <svg {...boite(LARGE, HAUT)}>
          <defs>
            <linearGradient id={`${cle}-brin`} {...AVANCE} x1={CYCLE} x2={A}>
              <stop data-arret="parti" offset="0" />
              <stop data-arret="leger" offset="0.12" />
              <stop data-arret="fort" offset="0.36" />
              <stop data-arret="plein" offset="0.52" />
            </linearGradient>
            <linearGradient id={`${cle}-garde`} {...AVANCE} x1={PART} x2={GARDE}>
              <stop data-arret="garde" offset="0" />
              <stop data-arret="garde" offset="0.3" />
              <stop data-arret="garde-parti" offset="1" />
            </linearGradient>
          </defs>
          {VERSES.map((d, k) => (
            <path key={k} data-trait="brin" d={d} stroke={url('brin')} />
          ))}
          <path data-trait="brin" d={GARDEE_AVANT} stroke={url('brin')} />
          <path data-trait="brin" data-garde="" d={GARDEE} stroke={url('garde')} />
        </svg>
      </span>
      <span className="fx-pf-battants" style={venir(PORTE)}>
        <svg {...boite(LARGE, HAUT)}>
          <defs>
            <linearGradient
              id={`${cle}-porte`}
              {...AVANCE}
              x1={PLAFOND[0]![0]}
              x2={PLAFOND[PLAFOND.length - 1]![0]}
            >
              <stop data-arret="garde-parti" offset="0" />
              <stop data-arret="battant" offset="0.4" />
              <stop data-arret="battant" offset="0.8" />
              <stop data-arret="garde-parti" offset="1" />
            </linearGradient>
          </defs>
          <path data-trait="battant" d={courbe(PLAFOND)} stroke={url('porte')} />
          <path data-trait="battant" d={courbe(MINIMUM)} stroke={url('porte')} />
        </svg>
      </span>
      <span className="fx-pf-pousse">
        <svg {...boite(LARGE, HAUT)}>
          <path data-trait="courbe" d={TRAIT} />
        </svg>
      </span>
      <span className="fx-main-pose fx-pf-decide" style={lieu(CYCLE, Y_JOUR)} />
      <span className="fx-pf-mot" data-mot="cycle" style={lieu(CYCLE, Y_JOUR, CYCLE + 110)}>
        {mots.cycle}
      </span>
      <span className="fx-pf-mot" data-mot="porte" style={lieu(PORTE, hauteurDuFlot(PORTE, 1))}>
        {mots.porte}
      </span>
      <span className="fx-pf-mot" data-mot="part" style={lieu(A, hauteurDuFlot(A, MILIEU), 860)}>
        {mots.part}
      </span>
      <span className="fx-pf-mot" data-mot="compte" style={lieu(A, COMPTE[COMPTE.length - 1]![1])}>
        {mots.compte}
      </span>
      <span className="fx-pf-mot" data-mot="plancher" style={lieu(A, Y_PLANCHER)}>
        {mots.plancher}
      </span>
      <Lueur />
      <Main />
    </div>
  );
});

const venir = (des: number) =>
  ({ '--fx-pf-des': ((des - DE) / (A - DE)).toFixed(4) }) as CSSProperties;
const lieu = (x: number, y: number, des = x) =>
  ({ left: enPart(x, LARGE), top: enPart(y, HAUT), ...venir(des) }) as CSSProperties;

const suivre: Avance = (t, racine) => {
  racine.style.setProperty('--fx-main-y', hauteurA(TRAIT, t, HAUT));
};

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
      <Tenue rejeu={tour} duree={3400} marge={MARGE} decritPar={`${cle}-phrases`} onAvance={suivre}>
        <Scene mots={mots} />
      </Tenue>
      <Phrases id={`${cle}-phrases`} lignes={lignes} videoId={videoId} onRevoir={onRevoir} />
    </SurfaceSchema>
  );
}
