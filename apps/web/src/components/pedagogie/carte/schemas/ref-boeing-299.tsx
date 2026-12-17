'use client';

import type { SchemaProps } from './commun';
import { CadreRef } from './ref-cadre';
import { PHOTOS } from './ref-photos';

/**
 * Reference `ref-boeing-299` (module 4, card « Ta lecture en six gestes »). The Boeing Model 299 seen from above (four
 * engines, 1935), drawn by hand, no photo ; under it the checklist that the crash of 30 October 1935 brought into use,
 * whose six lines are the six gestures of the card, checked one by one. The link between the crash and the checklist,
 * the locked elevator and "human memory" are sourced in the report of LOT-M4 (Walter J. Boyne, Air & Space Forces
 * Magazine, 2013). The six lines are the card's own words, shortened.
 */
export const LEGENDE =
  "Wright Field, 30 octobre 1935 : le Boeing Model 299 s'écrase au décollage, sa gouverne de profondeur restée verrouillée. L'Air Corps américain y voit la limite de la mémoire humaine, et donne à ses équipages des listes de vérification pour le décollage, le vol et l'atterrissage.";
export const DESCRIPTION =
  "Silhouette vue de dessus du Boeing Model 299, quadrimoteur de 1935, au-dessus d'une liste de vérification : ses six lignes, les six gestes de ta lecture, se cochent une à une.";

/** The six gestures of the card, in its order and its words. */
export const SIX_GESTES = [
  'Situe la tête du marché',
  'Encadre un seul mouvement, découpe-le',
  'Note le camp qui pousse',
  'Note le camp qui corrige',
  "Cherche le rejet, puis la bougie d'engagement",
  'Contrôle sur une unité de temps plus haute',
] as const;

/** The centres of the four engines, two on each wing. */
const MOTEURS = [92, 119, 181, 208];

export function Schema({ id }: SchemaProps) {
  return (
    <CadreRef id={id} classe="fx-ref-boeing-299" legende={LEGENDE} photo={PHOTOS['ref-boeing-299']}>
      <svg
        className="fx-ref-boeing-299-dessin"
        viewBox="0 0 300 146"
        role="img"
        aria-label={DESCRIPTION}
      >
        <g className="fx-ref-boeing-299-avion">
          <path
            className="fx-ref-boeing-299-corps"
            d="M144 116 L114 122 Q109 123 109 127 Q109 131 114 131 L144 134 Z M156 116 L186 122 Q191 123 191 127 Q191 131 186 131 L156 134 Z"
          />
          <path
            className="fx-ref-boeing-299-corps"
            d="M142 44 L58 52 Q50 53 50 57 Q50 61 58 62 L142 72 Z M158 44 L242 52 Q250 53 250 57 Q250 61 242 62 L158 72 Z"
          />
          {MOTEURS.map((x) => (
            <g key={x}>
              <rect
                className="fx-ref-boeing-299-corps fx-ref-boeing-299-moteur"
                x={x - 4.5}
                y="34"
                width="9"
                height="26"
                rx="4.5"
              />
              <line className="fx-ref-boeing-299-helice" x1={x - 9} y1="31" x2={x + 9} y2="31" />
            </g>
          ))}
          <path
            className="fx-ref-boeing-299-corps"
            d="M150 6 C155 6 158 14 158 24 L157 100 L153 138 L147 138 L143 100 L142 24 C142 14 145 6 150 6 Z"
          />
          <path
            className="fx-ref-boeing-299-vitrage"
            d="M147 14 Q150 11 153 14 L153 22 L147 22 Z"
          />
        </g>
      </svg>
      <ol className="fx-ref-boeing-299-liste">
        {SIX_GESTES.map((geste) => (
          <li key={geste} className="fx-ref-boeing-299-ligne">
            <svg className="fx-ref-boeing-299-case" viewBox="0 0 20 20" aria-hidden="true">
              <rect className="fx-ref-boeing-299-boite" x="1" y="1" width="18" height="18" rx="5" />
              <path className="fx-ref-boeing-299-coche" d="M5.5 10.5 L8.5 13.5 L14.5 6.5" />
            </svg>
            <span>{geste}</span>
          </li>
        ))}
      </ol>
    </CadreRef>
  );
}
