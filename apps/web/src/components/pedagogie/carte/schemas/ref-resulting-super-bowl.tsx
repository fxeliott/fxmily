'use client';

import type { SchemaProps } from './commun';
import { CadreRef } from './ref-cadre';

/**
 * Reference `ref-resulting-super-bowl` (module 1, card "La régularité bat l'intensité", the four cases). The last
 * eighteen yards of a field drawn to scale (16 units a yard): the line of scrimmage one yard from the goal line, the
 * pass, the defender who cuts it ; then the case "bonne décision, mauvais résultat" lights up. Above the field, the
 * mark of the game, simplified and redrawn by hand in one ink: the Lombardi trophy (its ball lying 38 degrees above
 * the horizon, laces on top, a straight-sided stand widening to its foot), then SUPER BOWL over XLIX, the widest and
 * heaviest, as the logo of Super Bowl XLIX stacks its words ; the trophy stands beside them, not above, and the
 * stadium behind it is left out. It heads the drawing like a title: it is never painted on the field, where it was
 * not. No logo of the league nor of a team, no colour of a team, no grass green: the field is the matter of the
 * formation, the end zone his blue.
 */
export const LEGENDE =
  "Super Bowl XLIX, 1er février 2015 : à un yard de l'en-but et à 26 secondes de la fin, Pete Carroll fait jouer une passe, interceptée. Dans « Thinking in Bets » (2018), Annie Duke y voit une bonne décision au mauvais résultat : juger une décision par son résultat, c'est le « resulting ».";
export const DESCRIPTION =
  "Le logo du Super Bowl XLIX redessiné (le trophée, SUPER BOWL et XLIX), puis les derniers mètres d'un terrain de football américain : à un yard de l'en-but, une passe part vers l'en-but et un défenseur l'intercepte.";

/**
 * The mark's box (its top left corner, its width and height). Its bottom stays well above the top of "1 yard", so the
 * measure never reads as a third line of the mark ; the left edge of its foot sits on the left edge of the field
 * (x = 6), whose top is at y = 26.
 */
export const LOGO = { x: 3.6, y: -66, largeur: 146, hauteur: 48 } as const;
/** The ball of the trophy, in the box of the mark, turned around its own centre. */
export const BALLON = { cx: 12, cy: 10.8, rx: 10.8, ry: 6.72, angle: -38 } as const;
/** The two words share one width: SUPER BOWL spaced to it, XLIX widened to it. */
export const MOTS = { x: 30, largeur: 116 } as const;

export const YARD = 16;
export const EN_BUT_X = 134;
export const MELEE_X = EN_BUT_X - YARD;
/** Where the defender cuts the pass, at the end of its arc: the ball ends in his hands. */
export const INTERCEPTION = { x: 150, y: 50 } as const;
const LANCEUR = { x: 70, y: 73 } as const;

export const CASES = [
  { decision: 'Bonne décision', resultat: 'bon résultat', allumee: false },
  { decision: 'Bonne décision', resultat: 'mauvais résultat', allumee: true },
  { decision: 'Mauvaise décision', resultat: 'bon résultat', allumee: false },
  { decision: 'Mauvaise décision', resultat: 'mauvais résultat', allumee: false },
] as const;

const LIGNE = [52, 64, 82, 94];

export function Schema({ id }: SchemaProps) {
  return (
    <CadreRef id={id} classe="fx-ref-resulting-super-bowl" legende={LEGENDE}>
      <svg
        className="fx-ref-resulting-super-bowl-dessin"
        viewBox={`0 ${LOGO.y - 4} 300 ${126 - LOGO.y + 4}`}
        role="img"
        aria-label={DESCRIPTION}
      >
        <g
          className="fx-ref-resulting-super-bowl-logo"
          transform={`translate(${LOGO.x} ${LOGO.y})`}
        >
          <g transform={`rotate(${BALLON.angle} ${BALLON.cx} ${BALLON.cy})`}>
            <ellipse
              className="fx-ref-resulting-super-bowl-trophee"
              cx={BALLON.cx}
              cy={BALLON.cy}
              rx={BALLON.rx}
              ry={BALLON.ry}
            />
            <line
              className="fx-ref-resulting-super-bowl-lacet"
              x1="7.2"
              y1="7.92"
              x2="15.6"
              y2="7.92"
            />
          </g>
          <path
            className="fx-ref-resulting-super-bowl-trophee"
            d="M6 18.72H18L15.84 22.08L18.48 44.4H5.52L8.16 22.08Z"
          />
          <rect
            className="fx-ref-resulting-super-bowl-trophee"
            x="2.4"
            y="45.12"
            width="19.2"
            height="2.88"
            rx="0.96"
          />
          <text
            className="fx-ref-resulting-super-bowl-marque"
            x={MOTS.x}
            y="13"
            textLength={MOTS.largeur}
            lengthAdjust="spacing"
          >
            SUPER BOWL
          </text>
          <text
            className="fx-ref-resulting-super-bowl-chiffres"
            x={MOTS.x}
            y="48"
            textLength={MOTS.largeur}
            lengthAdjust="spacingAndGlyphs"
          >
            XLIX
          </text>
        </g>
        <rect
          className="fx-ref-resulting-super-bowl-terrain"
          x="6"
          y="26"
          width="288"
          height="94"
          rx="6"
        />
        <rect
          className="fx-ref-resulting-super-bowl-enbut"
          x={EN_BUT_X}
          y="26"
          width={294 - EN_BUT_X}
          height="94"
          rx="6"
        />
        {Array.from({ length: 8 }, (_, j) => EN_BUT_X - YARD * (j + 1)).map((x) => (
          <g key={x}>
            <line className="fx-ref-resulting-super-bowl-repere" x1={x} y1="26" x2={x} y2="31" />
            <line className="fx-ref-resulting-super-bowl-repere" x1={x} y1="115" x2={x} y2="120" />
          </g>
        ))}
        <line
          className="fx-ref-resulting-super-bowl-repere"
          x1={EN_BUT_X - 5 * YARD}
          y1="26"
          x2={EN_BUT_X - 5 * YARD}
          y2="120"
        />
        <line
          className="fx-ref-resulting-super-bowl-but"
          x1={EN_BUT_X}
          y1="26"
          x2={EN_BUT_X}
          y2="120"
        />
        <line
          className="fx-ref-resulting-super-bowl-melee"
          x1={MELEE_X}
          y1="26"
          x2={MELEE_X}
          y2="120"
        />
        <path
          className="fx-ref-resulting-super-bowl-mesure"
          d={`M${MELEE_X} 16V21H${EN_BUT_X}V16`}
        />
        <text
          x={(MELEE_X + EN_BUT_X) / 2}
          y="11"
          textAnchor="middle"
          className="fx-ref-resulting-super-bowl-fort"
        >
          1 yard
        </text>
        <text x={(EN_BUT_X + 294) / 2 + 30} y="98" textAnchor="middle">
          en-but
        </text>
        {LIGNE.map((y) => (
          <g key={y}>
            <circle className="fx-ref-resulting-super-bowl-attaque" cx={MELEE_X - 7} cy={y} r="4" />
            <circle className="fx-ref-resulting-super-bowl-defense" cx={MELEE_X + 8} cy={y} r="4" />
          </g>
        ))}
        <circle
          className="fx-ref-resulting-super-bowl-attaque"
          cx={LANCEUR.x}
          cy={LANCEUR.y}
          r="5"
        />
        <circle className="fx-ref-resulting-super-bowl-attaque" cx="143" cy="63" r="5" />
        <path
          className="fx-ref-resulting-super-bowl-passe"
          d={`M${LANCEUR.x} ${LANCEUR.y}Q110 18 ${INTERCEPTION.x} ${INTERCEPTION.y}`}
        />
        <g className="fx-ref-resulting-super-bowl-defenseur">
          <circle
            className="fx-ref-resulting-super-bowl-defense"
            cx={INTERCEPTION.x}
            cy={INTERCEPTION.y}
            r="6"
          />
        </g>
        <ellipse
          className="fx-ref-resulting-super-bowl-ballon"
          cx={INTERCEPTION.x}
          cy={INTERCEPTION.y}
          rx="3.4"
          ry="2.2"
          transform={`rotate(-30 ${INTERCEPTION.x} ${INTERCEPTION.y})`}
        />
      </svg>
      <ul className="fx-ref-resulting-super-bowl-cases">
        {CASES.map((c) => (
          <li key={`${c.decision} ${c.resultat}`} aria-current={c.allumee ? 'true' : undefined}>
            {c.decision},
            <br />
            {c.resultat}
          </li>
        ))}
      </ul>
    </CadreRef>
  );
}
