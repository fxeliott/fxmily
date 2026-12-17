'use client';

import { Fragment, useId, useState, type CSSProperties } from 'react';

import { Enligne, type Revoir } from '../bloc-texte';
import { SurfaceSchema, useMouvementPermis, type SchemaProps } from './commun';
import { Tenue, type Avance } from './tenue';
import { Flou } from '../../lumiere-traits';
import { COPY as T } from '@/lib/pedagogie/copy';
import {
  AIRE,
  COURBE,
  DE,
  HAUT,
  LARGE,
  LIGNE,
  place,
  TOI,
} from '@/lib/pedagogie/gravure/carte4-place';
import { hauteurDe } from '@/lib/pedagogie/lumiere';

/**
 * Card 4, placement or trading. Two drawings of one make, each above its own line of the card's block,
 * in fields of the same height, as wide as their panel, each with its time under it. The placement: a capital handed to time,
 * whose line and light go by themselves, over their start and under it, while nothing touches them ; it ends where it began. The trading: you, a thin blue line at the
 * bottom of the field, level from one end to the other (it is no price and no account: it never goes up nor down), and
 * four fronts above it, each with its mass behind it, the banks, the funds, the algorithms, the pros. They are there before you come in ; as you
 * go on they press down one after the other, and the light left to you closes down.
 *
 * Both draw up to his hand, with a beam down to the rail and a light round the mark ; at rest both are whole, without them.
 * Blue is you, in both. No face, no red, no green, no value, no axis. Phone: one under the other ; wide: side by side.
 */
const K = 'schema.placement-ou-trading';
const ACTEURS = ['banques', 'fonds', 'algorithmes', 'pros'] as const;
/** The drawing keeps this share of its width empty on each side. */
const MARGE = DE / LARGE;
const ENTIERE = place(1);
const INSECABLE = String.fromCharCode(0xa0);
const BOITE = {
  viewBox: `0 0 ${LARGE} ${HAUT}`,
  preserveAspectRatio: 'none',
  'aria-hidden': true,
  focusable: false,
} as const;
const DESCEND = { x1: 0, y1: 0, x2: 0, y2: 1 } as const;
/** One soft light round him, gone on every side. */
const ROND = { gradientUnits: 'userSpaceOnUse', cx: 0, cy: 0, r: 1 } as const;
const DOUCEMENT = ['coeur', 'vif', 'pres', 'loin', 'bord', 'parti'];
const pourCent = (part: number) => `${(part * 100).toFixed(2)}%`;

/** A line of the block, its words up to the first « : » set in weight (the colon kept on the same line). */
function Ligne({
  ligne,
  videoId,
  onRevoir,
}: {
  ligne: string;
  videoId: string | null;
  onRevoir?: Revoir | undefined;
}) {
  const i = ligne.indexOf(' : ');
  if (i < 0) return <Enligne texte={ligne} videoId={videoId} onRevoir={onRevoir} />;
  return (
    <Fragment>
      <strong className="fx-arene-tete">{ligne.slice(0, i)}</strong>
      {`${INSECABLE}: `}
      <Enligne texte={ligne.slice(i + 3)} videoId={videoId} onRevoir={onRevoir} />
    </Fragment>
  );
}

/** The height of the curve at this share of its time, in percent of the field: the mark follows the line. */
const suivreLaCourbe: Avance = (t, racine) => {
  racine.style.setProperty('--fx-arene-y', pourCent(hauteurDe(COURBE, t) / HAUT));
};
/** The four of them press ; his line does not move. */
const serrer: Avance = (t, racine) => {
  const p = place(t);
  racine.querySelectorAll('.fx-arene-bandes [data-acteur]').forEach((e, k) => {
    e.setAttribute('d', p.bandes[k]!.d);
  });
  racine.querySelectorAll('.fx-arene-bandes [data-front]').forEach((e, k) => {
    e.setAttribute('d', p.bandes[k]!.front);
  });
  racine.querySelector('radialGradient')?.setAttribute('gradientTransform', p.rond);
  racine.querySelectorAll<HTMLElement>('.fx-arene-nom').forEach((e, k) => {
    e.style.top = pourCent(p.bandes[k]!.y);
  });
  racine.querySelector('[data-trait="aire"]')?.setAttribute('d', p.lumiere);
};
/** Kept to the characters a fragment reads the same in every engine. */
const useCle = () => `fx-lumiere-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

/** A drawing: the light, the line over it up to the hand, the beam down to the rail. */
function Trace({
  cle,
  aire,
  courbe,
  champ = false,
}: {
  cle: string;
  aire: string;
  courbe: string;
  /** The light is the whole room, round the line ; otherwise it goes down from the line. */
  champ?: boolean;
}) {
  const Degrade = champ ? 'radialGradient' : 'linearGradient';
  return (
    <Fragment>
      <span className="fx-arene-lumiere">
        <svg {...BOITE}>
          <defs>
            <Degrade
              id={cle}
              className="fx-arene-degrade"
              {...(champ ? { ...ROND, gradientTransform: ENTIERE.rond } : DESCEND)}
            >
              {(champ ? DOUCEMENT : ['coeur', 'parti']).map((nom, k, l) => (
                <stop key={nom} offset={k / (l.length - 1)} data-arret={nom} />
              ))}
            </Degrade>
          </defs>
          <path data-trait="aire" d={aire} fill={`url(#${cle})`} />
        </svg>
      </span>
      <span className="fx-arene-pousse">
        <svg {...BOITE}>
          <path data-trait="courbe" d={courbe} />
        </svg>
      </span>
      <span className="fx-arene-halo" />
      <span className="fx-arene-fil" />
    </Fragment>
  );
}

function Placement({ rejeu, decritPar }: { rejeu: number; decritPar: string }) {
  const cle = useCle();
  return (
    <Tenue rejeu={rejeu} marge={MARGE} decritPar={decritPar} onAvance={suivreLaCourbe}>
      <div
        className="fx-arene-dessin"
        data-dessin="placement"
        role="img"
        aria-label={T[`${K}.dessin-placement` as const]}
      >
        <Trace cle={cle} aire={AIRE} courbe={COURBE} />
        <span className="fx-arene-point" />
        <span className="fx-arene-bout" />
        <span className="fx-arene-mot" data-mot="capital">
          {T[`${K}.ton-capital` as const]}
        </span>
        <span className="fx-arene-mot" data-mot="temps">
          {T[`${K}.le-temps` as const]}
        </span>
      </div>
    </Tenue>
  );
}

/** He stands at one height: the mark and the word of his line are there at once, without a script too. */
const TIENT = { '--fx-arene-y': pourCent(TOI / HAUT) } as CSSProperties;
function Arene({ rejeu, decritPar }: { rejeu: number; decritPar: string }) {
  const cle = useCle();
  return (
    <Tenue rejeu={rejeu} marge={MARGE} decritPar={decritPar} onAvance={serrer}>
      <div
        className="fx-arene-dessin"
        data-dessin="arene"
        style={TIENT}
        role="img"
        aria-label={T[`${K}.dessin-trading` as const]}
      >
        <span className="fx-arene-bandes">
          <svg {...BOITE}>
            <defs>
              <Flou id={`${cle}-doux`} largeur={LARGE} hauteur={HAUT} force={5} />
              {/* A mass weighs on its lower side: that is where it presses. */}
              <linearGradient id={`${cle}-bande`} {...DESCEND}>
                <stop offset="0" stopOpacity="0.1" />
                <stop offset="1" stopOpacity="1" />
              </linearGradient>
            </defs>
            <g className="fx-arene-masses" filter={`url(#${cle}-doux)`}>
              {ENTIERE.bandes.map((b, k) => (
                <path key={k} data-acteur={ACTEURS[k]} d={b.d} fill={`url(#${cle}-bande)`} />
              ))}
            </g>
            {ENTIERE.bandes.map((b, k) => (
              <path key={k} data-front={ACTEURS[k]} d={b.front} />
            ))}
          </svg>
        </span>
        <Trace cle={cle} aire={ENTIERE.lumiere} courbe={LIGNE} champ />
        <span className="fx-arene-bout" />
        {ACTEURS.map((a, k) => (
          <span key={a} className="fx-arene-nom" style={{ top: pourCent(ENTIERE.bandes[k]!.y) }}>
            {T[`${K}.${a}` as const]}
          </span>
        ))}
        <span className="fx-arene-mot" data-mot="toi">
          {T[`${K}.toi` as const]}
        </span>
      </div>
    </Tenue>
  );
}

export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  const cle = useId();
  const dessins = [Placement, Arene];
  return (
    <SurfaceSchema
      id={id}
      className="fx-arene"
      titre={T[`${K}.titre` as const]}
      consigne={T['schema.tenue.consigne']}
      onRejouer={permis ? () => setTour((t) => t + 1) : undefined}
    >
      <div className="fx-arene-panneaux">
        {lignes.map((ligne, i) => {
          const Dessin = dessins[i];
          return (
            <div key={i} className="fx-arene-panneau">
              {Dessin ? <Dessin rejeu={tour} decritPar={`${cle}-${i}`} /> : null}
              <p className="fx-arene-texte" id={`${cle}-${i}`}>
                <Ligne ligne={ligne} videoId={videoId} onRevoir={onRevoir} />
              </p>
            </div>
          );
        })}
      </div>
    </SurfaceSchema>
  );
}
