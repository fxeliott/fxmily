'use client';

import { Fragment, memo, useId, useState, type CSSProperties } from 'react';

import { marqueursDe, premiereMinute, PuceTemps, type Marqueur } from '../bloc-texte';
import { COPY as T } from '@/lib/pedagogie/copy';
import {
  canne,
  fil,
  FORMATS,
  poisson,
  SA_VAGUE,
  SORTIE,
  uneFois,
  vagues,
  type Format,
} from '@/lib/pedagogie/gravure/d-cartes68-eau';
import {
  SchemaEnConstruction,
  SurfaceSchema,
  useMouvementPermis,
  type SchemaProps,
} from './commun';
import { sansMarqueurs } from './deux-facons-de-juger-une-perte';
import { Tenue, type Avance } from './tenue';

/**
 * Schema `ce-qui-peut-partir` (card 8).
 *
 * What it explains: what can leave you and what stays. One scene of light: the fish you are given, under the water, the
 * river, the rod of the one who fishes. The member moves on, and each goes out under his hand, one after the other, like
 * a lamp: its light leaves, its shape hardly stays (gone, not erased ; its word stays read). The gesture, one blue line
 * from the tip of the rod to the water, is the only thing that gets stronger: at the end it carries the whole image, and
 * one wave, the river gone, takes its light.
 *
 * At rest (server, no script, reduced motion, a drawing never reached) it is that end: the dim shapes, the words, the line.
 * The words are read in the block, never written here: each line split at its first colon, its list at its commas. The
 * two labels of the block name the two groups for a screen reader ; the scene says nothing more, it is hidden from it.
 * One chip for the block, its first minute, the other heard in the chip's label.
 */

interface Groupe {
  libelle: string;
  elements: string[];
  marqueurs: Marqueur[];
}

function groupe(ligne: string | undefined): Groupe | null {
  const m = /^(.+?)\s*:\s*(.+)$/u.exec(ligne?.trim() ?? '');
  if (!m?.[1] || !m[2]) return null;
  const elements = sansMarqueurs(m[2]).split(/,\s*/u).filter(Boolean);
  return elements.length > 0 ? { libelle: m[1], elements, marqueurs: marqueursDe(m[2]) } : null;
}

/** The share of the width left empty on each side, so the light stays under the hand. */
const MARGE = 0.04;

/** The water comes out of nothing on its bank and goes back to it on the other side, and below: eased, never an edge. */
const RIVE = [
  [0, 0],
  [0.05, 0.1],
  [0.12, 0.5],
  [0.2, 0.9],
  [0.28, 1],
  [0.72, 1],
  [0.84, 0.72],
  [0.93, 0.24],
  [1, 0],
] as const;
const FOND = [
  [0.72, 1],
  [0.82, 0.72],
  [0.92, 0.24],
  [1, 0],
] as const;

/** The gradients are of each drawing: a drawing that is not displayed lends nothing. */
const Scene = memo(function Scene({ format, id }: { format: Format; id: string }) {
  const [l, h] = format.boite;
  const eau = uneFois(`eau-${format.nom}`, () => vagues(format));
  const nom = (n: string) => `${id}-${format.nom}-${n}`;
  const url = (n: string) => `url(#${nom(n)})`;
  const [x, y] = format.entree;
  const portee = l * (format.nom === 'large' ? 0.2 : 0.4);
  const [px, py] = format.canne[3];
  const bete = format.poisson;
  const masque = (n: string) => (
    <mask id={nom(`m-${n}`)} maskUnits="userSpaceOnUse" x="0" y="0" width={l} height={h}>
      <rect width={l} height={h} fill={url(n)} />
    </mask>
  );
  return (
    <svg
      className="fx-partir-scene"
      data-format={format.nom}
      viewBox={`0 0 ${l} ${h}`}
      aria-hidden="true"
      focusable="false"
    >
      <defs data-fixe="">
        {eau.map((v, k) => (
          <linearGradient
            key={k}
            id={nom(`eau${k}`)}
            gradientUnits="userSpaceOnUse"
            x1="0"
            x2="0"
            y1={v.haut}
            y2={v.bas}
          >
            <stop className="fx-partir-e0" offset="0" />
            <stop className="fx-partir-e1" offset="1" />
          </linearGradient>
        ))}
        <linearGradient id={nom('rive')} gradientUnits="userSpaceOnUse" x1="0" x2={l} y1="0" y2="0">
          {RIVE.map(([ou, force]) => (
            <stop key={ou} offset={ou} stopColor="white" stopOpacity={force} />
          ))}
        </linearGradient>
        <linearGradient id={nom('fond')} x1="0" x2="0" y1="0" y2="1">
          {FOND.map(([ou, force]) => (
            <stop key={ou} offset={ou} stopColor="white" stopOpacity={force} />
          ))}
        </linearGradient>
        <linearGradient
          id={nom('corps')}
          gradientUnits="userSpaceOnUse"
          x1="0"
          x2="0"
          y1={bete.y - 16 * bete.e}
          y2={bete.y + 16 * bete.e}
        >
          <stop className="fx-partir-c0" offset="0" />
          <stop className="fx-partir-c1" offset="0.5" />
          <stop className="fx-partir-c2" offset="1" />
        </linearGradient>
        <linearGradient
          id={nom('canne')}
          gradientUnits="userSpaceOnUse"
          x1={l}
          x2={l - SORTIE}
          y1="0"
          y2="0"
        >
          <stop className="fx-partir-k0" offset="0.06" />
          <stop className="fx-partir-k1" offset="0.5" />
          <stop className="fx-partir-k2" offset="1" />
        </linearGradient>
        <radialGradient id={nom('eclat')}>
          <stop className="fx-partir-b0" offset="0" />
          <stop className="fx-partir-b1" offset="0.35" />
          <stop className="fx-partir-b2" offset="0.68" />
          <stop className="fx-partir-b3" offset="1" />
        </radialGradient>
        <radialGradient
          id={nom('portee')}
          gradientUnits="userSpaceOnUse"
          cx={x}
          cy={y}
          r={portee}
          gradientTransform={`translate(0 ${y * 0.55}) scale(1 0.45)`}
        >
          <stop offset="0" stopColor="white" stopOpacity="1" />
          <stop offset="0.35" stopColor="white" stopOpacity="0.62" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </radialGradient>
        {masque('rive')}
        {masque('fond')}
        {masque('portee')}
      </defs>
      {/* The line holds to the tip ; once the rod is gone it comes out of nothing: the one gradient that hears the hand. */}
      <defs>
        <linearGradient
          id={nom('fil')}
          gradientUnits="userSpaceOnUse"
          x1={px}
          y1={py}
          x2={x}
          y2={y}
        >
          <stop className="fx-partir-f0" offset="0" />
          <stop className="fx-partir-f1" offset="0.42" />
        </linearGradient>
      </defs>
      <g data-part="0">
        <path
          className="fx-partir-poisson"
          d={uneFois(`poisson-${format.nom}`, () => poisson(format))}
          fill={url('corps')}
        />
      </g>
      <g data-part="1" mask={url('m-fond')}>
        <g mask={url('m-rive')}>
          {eau.map((v, k) => (
            <path
              key={k}
              className="fx-partir-vague"
              style={{ '--k': k } as CSSProperties}
              d={v.fond}
              fill={url(`eau${k}`)}
            />
          ))}
          <g className="fx-partir-cretes">
            {eau.map((v, k) => (
              <path
                key={k}
                className="fx-partir-crete fx-partir-vague"
                style={{ '--k': k } as CSSProperties}
                d={v.crete}
              />
            ))}
          </g>
        </g>
      </g>
      <g data-part="2">
        <path
          className="fx-partir-canne"
          d={uneFois(`canne-${format.nom}`, () => canne(format))}
          fill={url('canne')}
        />
      </g>
      <g className="fx-partir-fil">
        <ellipse
          className="fx-partir-eclat"
          cx={x}
          cy={y}
          rx={portee}
          ry={portee * 0.32}
          fill={url('eclat')}
        />
        <g mask={url('m-portee')}>
          <path
            className="fx-partir-onde fx-partir-vague"
            style={{ '--k': SA_VAGUE } as CSSProperties}
            d={eau[SA_VAGUE]!.crete}
          />
        </g>
        <path
          className="fx-partir-ligne"
          d={uneFois(`fil-${format.nom}`, () => fil(format))}
          stroke={url('fil')}
        />
        <circle className="fx-partir-point" cx={x} cy={y} r="8.5" />
      </g>
    </svg>
  );
});

/** The crests of the water again, in the light of the hand: the sheet shows them only around it. One is his: it takes his
    blue ; the two others keep to their ink. */
const Reflet = memo(function Reflet({ format }: { format: Format }) {
  return (
    <svg
      className="fx-partir-reflet"
      data-format={format.nom}
      viewBox={`0 0 ${format.boite[0]} ${format.boite[1]}`}
      aria-hidden="true"
      focusable="false"
    >
      {uneFois(`eau-${format.nom}`, () => vagues(format)).map((v, k) => (
        <path
          key={k}
          className="fx-partir-vague"
          data-sienne={k === SA_VAGUE ? '' : undefined}
          style={{ '--k': k } as CSSProperties}
          d={v.crete}
        />
      ))}
    </svg>
  );
});

/** The words under the scene follow the same hand: told to their list alone, never to the card, so the scene is not
    restyled a second time. */
const suivre: Avance = (t, racine) => {
  racine.parentElement
    ?.querySelector<HTMLElement>('.fx-partir-liste')
    ?.style.setProperty('--fx-partir-t', t.toFixed(4));
};

export function Schema(props: SchemaProps) {
  const partir = groupe(props.lignes[0]);
  const reste = groupe(props.lignes[1]);
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  // Kept to the characters a fragment reads the same in every engine.
  const id = `fx-partir-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  if (!partir || !reste) return <SchemaEnConstruction {...props} />;
  const [nom, ...glose] = reste.elements;
  const marqueurs = [...partir.marqueurs, ...reste.marqueurs];
  const puce = premiereMinute(marqueurs, props.videoId);
  const titre = (
    <>
      {T['schema.ce-qui-peut-partir.titre']}
      {puce ? (
        <span className="fx-partir-puce">
          <PuceTemps
            videoId={puce.videoId}
            temps={puce.temps}
            onRevoir={props.onRevoir}
            autreSeance={props.videoId !== null && puce.videoId !== props.videoId}
            autres={marqueurs.filter((m) => m !== puce)}
          />
        </span>
      ) : null}
    </>
  );
  return (
    <SurfaceSchema
      id={props.id}
      titre={titre}
      consigne={T['schema.tenue.consigne-point']}
      onRejouer={permis ? () => setTour((t) => t + 1) : undefined}
    >
      <div className="fx-partir">
        <Tenue
          className="fx-partir-tenue"
          rejeu={tour}
          duree={3600}
          marge={MARGE}
          onAvance={suivre}
        >
          <div className="fx-partir-main" aria-hidden="true" />
          {FORMATS.map((f) => (
            <Fragment key={f.nom}>
              <Scene format={f} id={id} />
              <Reflet format={f} />
            </Fragment>
          ))}
        </Tenue>
        <ul className="fx-partir-liste" aria-label={partir.libelle}>
          {partir.elements.map((element, i) => (
            <li key={element} className="fx-partir-plaque" data-part={i}>
              <span>{element}</span>
            </li>
          ))}
        </ul>
        <div className="fx-partir-reste" role="group" aria-label={reste.libelle}>
          <span className="fx-partir-reste-nom">{nom}</span>
          {glose.length > 0 ? (
            <span className="fx-partir-reste-glose">{glose.join(', ')}</span>
          ) : null}
        </div>
      </div>
    </SurfaceSchema>
  );
}
