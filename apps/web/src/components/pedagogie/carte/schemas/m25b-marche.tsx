import type { CSSProperties } from 'react';

import type { Bougie } from '@/lib/pedagogie/gravure/b-carte5-bougie';
import { TOUT, formee } from '@/lib/pedagogie/gravure/m25b-marche';
import { enPart } from '@/lib/pedagogie/gravure/m4a-marche';

import { Bougies } from './bougies-pleines';

/** What the drawings of modules 4 and 5 share: a market. */
export const partDe = (v: number) => enPart(v, TOUT);

/** A field of candles ; whole as it is rendered. */
export function Marche({
  bougies,
  demi,
  className,
}: {
  bougies: readonly Bougie[];
  demi: number;
  className?: string;
}) {
  return (
    <div
      className={className ? `fx-bougies fx-m25b-marche ${className}` : 'fx-bougies fx-m25b-marche'}
    >
      <Bougies
        bougies={bougies}
        champ={{ largeur: TOUT, hauteur: TOUT, demi }}
        styleDe={(rang) => ({ '--p': 1, '--rang': rang }) as CSSProperties}
      />
    </div>
  );
}

/** The candles of a field, formed up to the hand ; only those that change are touched. */
export function former(champ: Element | null, bougies: readonly Bougie[], pas: number, x: number) {
  for (const e of champ?.querySelectorAll<SVGGElement>('.fx-bougie') ?? []) {
    const b = bougies[Number(e.style.getPropertyValue('--rang'))];
    if (!b) continue;
    const p = String(Number(formee(b, pas, x).toFixed(3)));
    if (e.style.getPropertyValue('--p') !== p) e.style.setProperty('--p', p);
  }
}

/** A line of the block without its last point. */
export const sansPoint = (ligne: string) => ligne.replace(/[.\s]+$/u, '');
