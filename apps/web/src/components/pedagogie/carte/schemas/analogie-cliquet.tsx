'use client';

import { memo, useId, useMemo, useState, type CSSProperties } from 'react';

import { COPY as T } from '@/lib/pedagogie/copy';
import {
  DE,
  HAUT,
  LARGE,
  PLANCHER,
  PLUS_HAUT,
  RESTE,
  SOMMET,
  TRACE,
  compteA,
  plancherA,
  plusHautA,
} from '@/lib/pedagogie/gravure/analogie-cliquet';
import { enPart } from '@/lib/pedagogie/gravure/m4a-marche';

import { SurfaceSchema, useMouvementPermis, type SchemaProps } from './commun';
import { Lueur, Main, boite, useCle } from './m4a-marche';
import { finir } from './prop-firms-commun';
import { Tenue, type Avance } from './tenue';

/**
 * The drawing inside the analogy of the floor that follows. Its words are written just above it: it shows the one thing
 * they ask to imagine, a level that goes one way only. The account is the member's, in blue ; its highest so far is a thin
 * thread it pushes up ; the floor is the firm's, in ink, always the same distance under that highest. Under the hand the
 * floor of the moment goes on ahead: it goes up with a new highest, and when the account comes down it stops dead, and its
 * ink firms up as the account nears it. No key, no wheel: the gesture is the ratchet. The account ends where it started,
 * under its highest: the light between it and the floor, its margin, is what got thinner.
 *
 * Every word is cut from the line of the analogy ; a line that tells another story draws nothing, its words stay above.
 */
const MARGE = DE / LARGE;

interface Mots {
  readonly dit: string;
  readonly monte: string;
  readonly suit: string;
  readonly baisse: string;
  readonly bloque: string;
}
const petit = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Its two sentences « cause : effect. », and the four pieces the drawing names ; null for another story. */
function motsDe(texte: string): Mots | null {
  const [un, deux, trop] = [...texte.matchAll(/([^.:\s][^.:]*?)\s:\s([^.:]+?)\./gu)];
  if (!un || !deux || trop) return null;
  const suit = un[2]!.replace(/\sd['’]autant$/u, '');
  const monte = petit(un[1]!);
  const baisse = petit(deux[1]!);
  const bloque = deux[2]!;
  if (!/ monte$/u.test(monte) || !/ monte$/u.test(suit)) return null;
  if (!/ baisse$/u.test(baisse) || !/ ne bouge pas$/u.test(bloque)) return null;
  return { dit: `${un[0]} ${deux[0]}`, monte, suit, baisse, bloque };
}

const suivre: Avance = (t, racine) => {
  const dire = (nom: string, v: string) => racine.style.setProperty(nom, v);
  dire('--fx-main-y', enPart(compteA(t), HAUT));
  dire('--fx-cliquet-haut', enPart(plusHautA(t), HAUT));
  dire('--fx-cliquet-sol', enPart(plancherA(t), HAUT));
  dire('--fx-pf-sol', enPart(HAUT - plancherA(t), HAUT));
  dire(
    '--fx-cliquet-bas',
    ((compteA(t) - plusHautA(t)) / (plancherA(t) - plusHautA(t))).toFixed(3),
  );
};

/** Where a word stands, and the share of the time from which it is there. */
const lieu = (x: number, y: number, des: number) =>
  ({
    '--fx-cliquet-x': enPart(x, LARGE),
    top: enPart(y, HAUT),
    '--fx-pf-des': des.toFixed(3),
  }) as CSSProperties;

const Scene = memo(function Scene({ mots, dit }: { mots: Mots; dit: string }) {
  const cle = useCle('cliquet');
  const url = (nom: string) => `url(#${cle}-${nom})`;
  return (
    <div
      id={dit}
      className="fx-pf-scene"
      data-scene="cliquet"
      role="img"
      aria-label={mots.dit}
      style={
        {
          ...finir(MARGE, compteA(1) / HAUT, plancherA(1) / HAUT),
          '--fx-cliquet-sol-fin': enPart(plancherA(1), HAUT),
        } as CSSProperties
      }
    >
      <span className="fx-pf-lumiere">
        <svg {...boite(LARGE, HAUT)}>
          <defs>
            <linearGradient
              id={`${cle}-reste`}
              gradientUnits="userSpaceOnUse"
              x1={0}
              x2={0}
              y1={compteA(SOMMET)}
              y2={plancherA(0)}
            >
              <stop data-arret="vif" offset="0" />
              <stop data-arret="reste" offset="1" />
            </linearGradient>
          </defs>
          <path data-trait="aire" d={RESTE} fill={url('reste')} />
          <path data-trait="ombre" d={PLANCHER} />
        </svg>
      </span>
      <span className="fx-pf-avenir">
        <svg {...boite(LARGE, HAUT)}>
          <path data-trait="avenir" d={TRACE} />
        </svg>
      </span>
      <span className="fx-cliquet-haut">
        <svg {...boite(LARGE, HAUT)}>
          <path data-trait="plus-haut" d={PLUS_HAUT} />
        </svg>
      </span>
      <span className="fx-pf-pousse">
        <svg {...boite(LARGE, HAUT)}>
          <path data-trait="plancher" d={PLANCHER} />
          <path data-trait="courbe" d={TRACE} />
        </svg>
      </span>
      <span className="fx-cliquet-avant">
        <svg {...boite(LARGE, HAUT)}>
          <path data-niveau="plus-haut" d={`M0 0H${LARGE}`} />
          <path data-niveau="plancher" d={`M0 0H${LARGE}`} />
        </svg>
      </span>
      <span className="fx-cliquet-point" />
      <span className="fx-pf-mot" data-mot="monte" style={lieu(410, 0, 0)}>
        {mots.monte}
      </span>
      <span className="fx-pf-mot" data-mot="suit" style={lieu(200, 254, 0.12)}>
        {mots.suit}
      </span>
      <span className="fx-pf-mot" data-mot="baisse" style={lieu(550, 46, 0.5)}>
        {mots.baisse}
      </span>
      <span className="fx-pf-mot" data-mot="bloque" style={lieu(440, 200, 0.5)}>
        {mots.bloque}
      </span>
      <Lueur />
      <Main />
    </div>
  );
});

export function Schema({ id, lignes }: SchemaProps) {
  const texte = lignes.join(' ');
  const mots = useMemo(() => motsDe(texte), [texte]);
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  const dit = useId();
  if (!mots) return null;
  return (
    <SurfaceSchema
      id={id}
      className="fx-pf fx-cliquet"
      consigne={T['schema.tenue.consigne-point']}
      onRejouer={permis ? () => setTour((t) => t + 1) : undefined}
    >
      <Tenue rejeu={tour} duree={4200} marge={MARGE} decritPar={dit} onAvance={suivre}>
        <Scene mots={mots} dit={dit} />
      </Tenue>
    </SurfaceSchema>
  );
}
