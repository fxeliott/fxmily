'use client';

import type { CSSProperties } from 'react';

import type { SchemaProps } from './commun';
import { CadreRef } from './ref-cadre';

/**
 * Reference `ref-robinhood-confettis` (module 1, card "Le trading n'est pas passif"). A phone drawn in the matter of
 * the formation, one filled button, and the rain of confetti that left it at the purchase, fell, and went out. The
 * broker is named in the legend only: no logo, no copy of its screens, and its button keeps the filled control of the
 * formation (red and green stay on the candles of the market). The still drawing is the burst, gone dim.
 */
export const LEGENDE =
  "Robinhood, appli de courtage : une pluie de confettis saluait le premier achat. Le régulateur du Massachusetts y a vu un jeu qui vise les débutants (plainte de décembre 2020) ; l'appli les a retirés le 31 mars 2021.";
export const DESCRIPTION =
  "Un téléphone dessiné : on appuie sur le bouton Acheter, une pluie de confettis jaillit du bouton, retombe, puis s'éteint.";

/** The centre of the button, where every piece starts ; the drift of the fall, in units of the drawing. */
export const BOUTON = { x: 150, y: 215 } as const;
export const CHUTE = 28;
const TEINTES = ['bleu', 't1', 'clair', 't2'] as const;
const FORMES = ['long', 'rond', 'court'] as const;

/** 36 pieces fanned over the upper half-turn by the golden angle: the same drawing on the server and in the browser. */
export const CONFETTIS = Array.from({ length: 36 }, (_, k) => {
  const angle = ((-168 + ((k * 137.5) % 156)) * Math.PI) / 180;
  const portee = 62 + ((k * 41) % 89);
  const x = Math.round(BOUTON.x + Math.cos(angle) * portee * 0.92);
  const y = Math.round(BOUTON.y + Math.sin(angle) * portee) + CHUTE;
  return {
    k,
    x,
    y,
    dx: BOUTON.x - x,
    dy: BOUTON.y - y + CHUTE,
    rang: k % 8,
    tourne: ((k * 47) % 180) - 90,
    teinte: TEINTES[k % TEINTES.length]!,
    forme: FORMES[k % FORMES.length]!,
  };
});

function Piece({ forme, tourne, teinte }: (typeof CONFETTIS)[number]) {
  const commun = {
    className: 'fx-ref-robinhood-confettis-piece',
    'data-teinte': teinte,
    transform: `rotate(${tourne})`,
  };
  if (forme === 'rond') return <circle r="3.2" {...commun} />;
  if (forme === 'long') return <rect x="-1.8" y="-5" width="3.6" height="10" rx="1" {...commun} />;
  return <rect x="-3.5" y="-1.8" width="7" height="3.6" rx="1" {...commun} />;
}

export function Schema({ id }: SchemaProps) {
  return (
    <CadreRef id={id} classe="fx-ref-robinhood-confettis" legende={LEGENDE}>
      <svg
        className="fx-ref-robinhood-confettis-dessin"
        viewBox="0 0 300 260"
        role="img"
        aria-label={DESCRIPTION}
      >
        <rect
          className="fx-ref-robinhood-confettis-coque"
          x="100"
          y="6"
          width="100"
          height="248"
          rx="22"
        />
        <path
          className="fx-ref-robinhood-confettis-arete"
          d="M150 6.75H178A21.25 21.25 0 0 1 199.25 28V110"
        />
        <rect
          className="fx-ref-robinhood-confettis-ecran"
          x="106"
          y="12"
          width="88"
          height="236"
          rx="16"
        />
        <rect
          className="fx-ref-robinhood-confettis-encoche"
          x="136"
          y="18"
          width="28"
          height="7"
          rx="3.5"
        />
        <polyline
          className="fx-ref-robinhood-confettis-cours"
          points="116,92 125,84 133,88 142,72 151,78 160,62 169,68 178,52 185,56"
        />
        <g className="fx-ref-robinhood-confettis-bouton">
          <rect x="110" y="200" width="80" height="30" rx="15" />
          <text x={BOUTON.x} y={BOUTON.y} textAnchor="middle" dominantBaseline="central">
            Acheter
          </text>
        </g>
        {CONFETTIS.map((c) => (
          <g key={c.k} transform={`translate(${c.x} ${c.y})`}>
            <g
              className="fx-ref-robinhood-confettis-saut"
              style={
                {
                  '--fx-ref-dx': `${c.dx}px`,
                  '--fx-ref-dy': `${c.dy}px`,
                  '--fx-ref-rang': c.rang,
                } as CSSProperties
              }
            >
              <g className="fx-ref-robinhood-confettis-chute">
                <Piece {...c} />
              </g>
            </g>
          </g>
        ))}
      </svg>
    </CadreRef>
  );
}
