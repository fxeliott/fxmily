import type { CSSProperties } from 'react';

import { enPart } from '@/lib/pedagogie/gravure/m4a-marche';
import { hauteurDe } from '@/lib/pedagogie/lumiere';

import type { Revoir } from '../bloc-texte';
import { LigneDuBloc } from './ligne-du-bloc';

/** What the four drawings of the prop firm cards share: the sentences of the block under the drawing, and where the mark rests. */

/** The height of a drawn line at this share of it, for the mark that follows it. */
export const hauteurA = (trace: string, t: number, haut: number) =>
  enPart(hauteurDe(trace, t), haut);

/** The share of the width a drawing keeps empty on each side: the same for its ruler and for its sheet. */
export const marger = (marge: number) => ({ '--fx-pf-de': enPart(marge, 1) }) as CSSProperties;

/** Where the mark rests when the drawing is whole and nothing has moved it. */
export const finir = (marge: number, part: number, sol = 1) =>
  ({
    ...marger(marge),
    '--fx-main-fin': enPart(part, 1),
    '--fx-pf-sol-fin': enPart(1 - sol, 1),
  }) as CSSProperties;

export function Phrases({
  id,
  lignes,
  videoId,
  onRevoir,
}: {
  id: string;
  lignes: readonly string[];
  videoId: string | null;
  onRevoir?: Revoir | undefined;
}) {
  return (
    <ul className="fx-pf-phrases" id={id}>
      {lignes.map((ligne, i) => (
        <li key={i}>
          <LigneDuBloc ligne={ligne} videoId={videoId} onRevoir={onRevoir} />
        </li>
      ))}
    </ul>
  );
}
