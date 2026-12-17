'use client';

import { memo, useId, useMemo, useState, type CSSProperties } from 'react';

import { COPY as T } from '@/lib/pedagogie/copy';
import {
  A,
  BASCULE,
  DE,
  HAUT,
  LARGE,
  sol,
  tracer,
  type Trace,
} from '@/lib/pedagogie/gravure/base-du-lendemain';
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
 * Schema `base-du-lendemain`: a gain still open counts in the base of the next day, and may leave. The line is the equity.
 * At the reset the photo is taken: the higher of the two is kept, and from there the base is a level that no longer
 * follows him. Under the base hangs the margin of the day ; when the open gain leaves, the light between the base and his
 * line goes gray: nothing was closed at a loss, and that part of the day is already spent. What is left of it is blue,
 * down to the thread of the day's limit.
 *
 * Every word and every number is the block's, the heights too. The drawing is hidden from a screen reader, which reads the
 * sentences.
 */
const MARGE = DE / LARGE;

/** The words and numbers of the block ; null when its sentences do not tell this story. */
function motsDe(lignes: readonly string[]) {
  const [soir, photo, matin] = lignes.map((l) => teteEtSuite(l));
  const heure = /(heure .+)$/u.exec(soir?.tete ?? '');
  const niveaux = /^((\S+) (\d+)),.+, ((\S+) (\d+))\.?$/u.exec(soir?.suite ?? '');
  const base = /^la (.+) vaut (\d+)\.?$/u.exec(photo?.suite ?? '');
  const quand = /^(.+?),/u.exec(matin?.tete ?? '');
  const fin = /^(\S+ (\d+))\.?$/u.exec(matin?.suite ?? '');
  const perdu = /, (\d+ de ta marge)\b.*? sont (.+?)\.?$/u.exec(lignes[3] ?? '');
  if (!photo?.tete || !heure || !niveaux || !base || !quand || !fin || !perdu) return null;
  const trace = tracer({
    solde: Number(niveaux[3]),
    equite: Number(niveaux[6]),
    base: Number(base[2]),
    matin: Number(fin[2]),
  });
  if (!trace) return null;
  return {
    trace,
    heure: heure[1]!,
    solde: niveaux[1]!,
    equite: niveaux[4]!,
    base: `${base[1]!} ${base[2]!}`,
    quand: quand[1]!.charAt(0).toLowerCase() + quand[1]!.slice(1),
    matin: fin[1]!,
    perdu: [perdu[1]!, perdu[2]!] as const,
  };
}
type Mots = NonNullable<ReturnType<typeof motsDe>>;

const DESCEND = { gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0 } as const;

const Scene = memo(function Scene({ mots, trace }: { mots: Mots; trace: Trace }) {
  const cle = useCle('pf');
  const url = (nom: string) => `url(#${cle}-${nom})`;
  return (
    <div
      className="fx-pf-scene"
      data-scene="base"
      aria-hidden="true"
      style={
        {
          ...finir(MARGE, trace.yMatin / HAUT, trace.yLimite / HAUT),
          '--fx-pf-bascule': enPart(BASCULE, LARGE),
          '--fx-pf-des-bascule': ((BASCULE - DE) / (A - DE)).toFixed(4),
        } as CSSProperties
      }
    >
      <span className="fx-pf-lumiere">
        <svg {...boite(LARGE, HAUT)}>
          <defs>
            <linearGradient id={`${cle}-reste`} {...DESCEND} y1={trace.yBase} y2={trace.yLimite}>
              <stop data-arret="vif" offset="0" />
              <stop data-arret="vif" offset="0.4" />
              <stop data-arret="reste" offset="1" />
            </linearGradient>
            <linearGradient id={`${cle}-perdu`} {...DESCEND} y1={trace.yBase} y2={trace.yMatin}>
              <stop data-arret="eteint" offset="0" />
              <stop data-arret="eteint-loin" offset="1" />
            </linearGradient>
          </defs>
          <path data-trait="aire" d={aire(trace.apres, trace.yLimite)} fill={url('reste')} />
          <path data-trait="aire" d={aire(trace.apres, trace.yBase)} fill={url('perdu')} />
        </svg>
      </span>
      <span
        className="fx-pf-niveau"
        data-niveau="base"
        style={{ top: enPart(trace.yBase, HAUT) }}
      />
      <span
        className="fx-pf-niveau"
        data-niveau="limite"
        style={{ top: enPart(trace.yLimite, HAUT) }}
      />
      <span className="fx-pf-avenir">
        <svg {...boite(LARGE, HAUT)}>
          <path data-trait="avenir" d={courbe(trace.equite)} />
        </svg>
      </span>
      <span className="fx-pf-pousse">
        <svg {...boite(LARGE, HAUT)}>
          <path data-trait="courbe" d={courbe(trace.equite)} />
        </svg>
      </span>
      <span
        className="fx-pf-bascule"
        style={{
          left: enPart(BASCULE, LARGE),
          top: enPart(trace.yBase, HAUT),
          bottom: enPart(HAUT - trace.yLimite, HAUT),
        }}
      />
      <span className="fx-pf-marque" style={lieu(BASCULE, trace.yBase)} />
      <span className="fx-pf-mot" data-mot="solde" style={lieu(DE, trace.ySolde)}>
        {mots.solde}
      </span>
      <span className="fx-pf-mot" data-mot="equite" style={lieu(BASCULE, trace.yBase)}>
        {mots.equite}
      </span>
      <span className="fx-pf-mot" data-mot="base" style={lieu(A, trace.yBase, 600)}>
        {mots.base}
      </span>
      <span className="fx-pf-mot" data-mot="perdu" style={lieu(A, trace.yBase, 860)}>
        <span>{mots.perdu[0]}</span> <span>{mots.perdu[1]}</span>
      </span>
      <span className="fx-pf-mot" data-mot="matin" style={lieu(A, trace.yMatin, A)}>
        {mots.matin}
      </span>
      <span
        className="fx-pf-mot"
        data-sous=""
        data-mot="heure"
        style={{ left: enPart(BASCULE, LARGE) }}
      >
        {mots.heure}
      </span>
      <span className="fx-pf-mot" data-sous="" data-mot="quand">
        {mots.quand}
      </span>
      <Lueur />
      <Main />
    </div>
  );
});

/** Where a mark stands, and the share of the time from which it is there. */
const lieu = (x: number, y: number, des = x) =>
  ({
    left: enPart(x, LARGE),
    top: enPart(y, HAUT),
    '--fx-pf-des': ((des - DE) / (A - DE)).toFixed(4),
  }) as CSSProperties;

export function Schema(props: SchemaProps) {
  const { id, lignes, videoId, onRevoir } = props;
  const texte = lignes.join('\n');
  const mots = useMemo(() => motsDe(texte.split('\n')), [texte]);
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  const cle = useId();
  const suivre = useMemo<Avance | undefined>(() => {
    if (!mots) return undefined;
    const trait = courbe(mots.trace.equite);
    return (t, racine) => {
      racine.style.setProperty('--fx-main-y', hauteurA(trait, t, HAUT));
      racine.style.setProperty('--fx-pf-sol', enPart(HAUT - sol(mots.trace, t), HAUT));
    };
  }, [mots]);
  if (!mots || lignes.length !== 4) return <SchemaEnConstruction {...props} />;
  return (
    <SurfaceSchema
      id={id}
      className="fx-pf"
      consigne={T['schema.tenue.consigne']}
      onRejouer={permis ? () => setTour((t) => t + 1) : undefined}
    >
      <Tenue rejeu={tour} duree={3200} marge={MARGE} decritPar={`${cle}-phrases`} onAvance={suivre}>
        <Scene mots={mots} trace={mots.trace} />
      </Tenue>
      <Phrases id={`${cle}-phrases`} lignes={lignes} videoId={videoId} onRevoir={onRevoir} />
    </SurfaceSchema>
  );
}
