import { useId, type CSSProperties } from 'react';

import { SurfaceSchema, type SchemaProps } from './commun';
import { LigneDuBloc } from './ligne-du-bloc';
import { boite } from './m4a-marche';
import {
  CHAMP,
  LUEURS,
  REBONDS,
  TRACE,
  ZONE,
  traitDe,
} from '@/lib/pedagogie/gravure/poussee-puis-correction';

/**
 * Module 4, a push and its correction. One rising trend as a line, as he draws it: the push goes up in one stroke ; the
 * correction comes down by jolts, each small rebound in his blue, lit at its foot, where the buyers brake it ; then one more
 * push. Read still, all at once: the two shapes are compared side by side, so nothing is held back for the hand. Each of
 * the first three lines of the block stands over its phase ; more lines come under the drawing. No word is its own.
 */
const PHASES = 3;
const BOITE = boite(CHAMP.largeur, CHAMP.hauteur);
/** Where the correction stands: the columns of the words, wide. */
const BORNES = {
  '--fx-a-coups-de': `${ZONE.de.toFixed(2)}%`,
  '--fx-a-coups-a': `${ZONE.a.toFixed(2)}%`,
} as CSSProperties;
const place = (x: number, y: number) =>
  ({ '--fx-main-x': `${x.toFixed(2)}%`, '--fx-main-y': `${y.toFixed(2)}%` }) as CSSProperties;

export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  const nom = useId();
  const texte = { videoId, onRevoir };
  const phases = lignes.slice(0, PHASES);
  return (
    <SurfaceSchema
      id={id}
      className="fx-a-coups"
      style={BORNES}
      aria-labelledby={phases.length ? nom : undefined}
    >
      {phases.length ? (
        <ol id={nom} className="fx-a-coups-mots">
          {phases.map((ligne, k) => (
            <li key={k} data-phase={k}>
              <LigneDuBloc fort ligne={ligne} {...texte} />
            </li>
          ))}
        </ol>
      ) : null}
      <div className="fx-a-coups-champ" aria-hidden="true">
        {LUEURS.map(({ x, y }, k) => (
          <span key={k} className="fx-main-halo" style={place(x, y)} />
        ))}
        <svg {...BOITE}>
          <path data-trait="prix" d={TRACE} />
          {REBONDS.map((r, k) => (
            <path key={k} data-trait="rebond" d={traitDe(r)} />
          ))}
        </svg>
      </div>
      {lignes.slice(PHASES).map((ligne, i) => (
        <p key={i} className="fx-a-coups-ligne">
          <LigneDuBloc fort ligne={ligne} {...texte} />
        </p>
      ))}
    </SurfaceSchema>
  );
}
