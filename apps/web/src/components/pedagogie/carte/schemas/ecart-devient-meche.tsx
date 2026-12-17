'use client';

import { useId, useState, type CSSProperties } from 'react';

import { Bougies } from './bougies-pleines';
import { SurfaceSchema, useMouvementPermis, type SchemaProps } from './commun';
import { LigneDuBloc } from './ligne-du-bloc';
import { Main, boite, useCle } from './m4a-marche';
import { Tenue, type Avance } from './tenue';
import { placeDe, sens, type Bougie } from '@/lib/pedagogie/gravure/b-carte5-bougie';
import {
  AVANT,
  CAS,
  CHAMP,
  CLOTURE,
  OUVERTURE,
  REPERE_X,
  apresA,
  ouvertureA,
  pente,
  vide,
  type Cas,
} from '@/lib/pedagogie/gravure/ecart-devient-meche';
import { enPart } from '@/lib/pedagogie/gravure/m4a-marche';

/**
 * Schema `ecart-devient-meche` (module 2, the no gaps candle). One gesture, two markets: the member holds the open of the
 * candle after the gap and brings it up to the close before it. On the first, which finished above, what the body leaves
 * behind is a wick ; on the second, which had gone on down, the gap fills with body. The blue line from the close to the
 * open is what he holds: a slope over the gap, flat when there is none left. Nothing else of the candle moves.
 *
 * The words in the drawing are read in the block (each shows only if its line says it) ; the scene is hidden from a screen
 * reader, the lines of the block say it all, under their own drawing.
 */
const MARGE = 0.06;
const DU_BLOC: Record<Cas, string> = { meche: 'mèche', corps: 'corps' };
const DEDANS = boite(100, 100);
/** The gap as light: it comes out of nothing at the close before, and goes back to it at the candle. */
const VOILE = [
  [0, 0],
  [0.18, 0.12],
  [0.38, 0.28],
  [0.58, 0.34],
  [0.76, 0.22],
  [0.9, 0.08],
  [1, 0],
] as const;
const PLACE = {
  '--fx-main-x': enPart(REPERE_X, 100),
  '--fx-gap-cloture': enPart(CLOTURE, 100),
} as CSSProperties;

const avance =
  (cas: Cas): Avance =>
  (t, racine) => {
    const ouvre = ouvertureA(t);
    const { corps } = placeDe(apresA(cas, t), CHAMP);
    racine.style.setProperty('--fx-main-y', enPart(ouvre, 100));
    const rect = racine.querySelector('[data-apres] rect');
    rect?.setAttribute('y', corps.y);
    rect?.setAttribute('height', corps.height);
    racine.querySelector('[data-trait="vide"]')?.setAttribute('d', vide(ouvre));
    racine.querySelector('[data-trait="pente"]')?.setAttribute('d', pente(ouvre));
  };
const AVANCE = { meche: avance('meche'), corps: avance('corps') } as const;

/** The candle after the gap, whole: its wick from its high to its low, its body from its open to its close. */
function Apres({ bougie, id }: { bougie: Bougie; id: string }) {
  const { meche, corps } = placeDe(bougie, CHAMP);
  return (
    <svg
      className="fx-bougies-sens"
      data-bougie={sens(bougie)}
      data-apres=""
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop data-jour="haut" offset="0" />
          <stop data-jour="bas" offset="1" />
        </linearGradient>
      </defs>
      <g className="fx-bougie">
        <line {...meche} />
        <rect {...corps} style={{ fill: `url("#${id}")` }} />
      </g>
    </svg>
  );
}

/** Where the body was before: it stays round the wick while he holds it, and goes out: whole, it is a wick. */
function Laisse() {
  const avant: Bougie = { ...CAS.meche, ouvre: OUVERTURE, ferme: CLOTURE };
  return (
    <svg
      className="fx-bougies-sens fx-gap-laisse"
      data-bougie={sens(avant)}
      aria-hidden="true"
      focusable="false"
    >
      <g className="fx-bougie">
        <rect {...placeDe(avant, CHAMP).corps} style={{ fill: 'currentColor' }} />
      </g>
    </svg>
  );
}

function Dessin({
  cas,
  rejeu,
  decritPar,
  dit,
}: {
  cas: Cas;
  rejeu: number;
  decritPar: string;
  dit: (mot: string) => boolean;
}) {
  const id = useCle('gap');
  return (
    <Tenue rejeu={rejeu} marge={MARGE} decritPar={decritPar} onAvance={AVANCE[cas]}>
      <div className="fx-gap-champ" data-cas={cas} aria-hidden="true" style={PLACE}>
        <span className="fx-main-halo" />
        <svg className="fx-gap-calque" {...DEDANS}>
          <defs>
            <linearGradient id={`${id}v`} x1="0" x2="1" y1="0" y2="0">
              {VOILE.map(([ou, force]) => (
                <stop key={ou} offset={ou} stopOpacity={force} />
              ))}
            </linearGradient>
          </defs>
          <path data-trait="vide" d={vide(CLOTURE)} fill={`url(#${id}v)`} />
        </svg>
        <div className="fx-bougies fx-gap-marche">
          <Bougies bougies={AVANT} champ={CHAMP} />
          {cas === 'meche' ? <Laisse /> : null}
          <Apres bougie={apresA(cas, 1)} id={`${id}b`} />
        </div>
        <svg className="fx-gap-calque" {...DEDANS}>
          <path data-trait="pente" d={pente(CLOTURE)} />
        </svg>
        <Main />
        {dit('gap') ? (
          <span className="fx-gap-mot" data-mot="gap">
            gap
          </span>
        ) : null}
        {dit(DU_BLOC[cas]) ? (
          <span className="fx-gap-mot" data-mot={cas}>
            {DU_BLOC[cas]}
          </span>
        ) : null}
      </div>
    </Tenue>
  );
}

export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  const cle = useId();
  // The first two lines tell the candle that finished above, before and after ; the last one, the other.
  const groupes: readonly (readonly [Cas, readonly string[]])[] = [
    ['meche', lignes.slice(0, 2)],
    ['corps', lignes.slice(2)],
  ];
  return (
    <SurfaceSchema
      id={id}
      className="fx-gap"
      onRejouer={permis ? () => setTour((t) => t + 1) : undefined}
    >
      <div className="fx-gap-panneaux">
        {groupes.map(([cas, siennes]) => (
          <div key={cas} className="fx-gap-panneau">
            <Dessin
              cas={cas}
              rejeu={tour}
              decritPar={`${cle}-${cas}`}
              dit={(mot) => siennes.some((l) => l.split(/[\s.,;:]+/u).includes(mot))}
            />
            <div className="fx-gap-lignes" id={`${cle}-${cas}`}>
              {siennes.map((ligne, i) => (
                <p key={i}>
                  <LigneDuBloc ligne={ligne} videoId={videoId} onRevoir={onRevoir} />
                </p>
              ))}
            </div>
          </div>
        ))}
      </div>
    </SurfaceSchema>
  );
}
