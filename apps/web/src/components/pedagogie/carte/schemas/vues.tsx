'use client';

import { useSyncExternalStore } from 'react';

import { BoutonSecondaire } from './commun';

/**
 * A drawing told in a few views, one button per view (module 2: the RSI, the ray or the line). On the server, during the
 * hydration and without a script, nothing can be chosen: every view is drawn, one under the other, so a page read with
 * no gesture, on paper or by a capture, holds the whole drawing. Once the script runs, one view at a time, and the
 * buttons say which by their filled round as well as by their edge (never the colour alone).
 */
const rien = () => () => {};

/** True once the page runs its script ; the server and the hydration say no. */
export function useScriptPret(): boolean {
  return useSyncExternalStore(
    rien,
    () => true,
    () => false,
  );
}

export function ChoixDeVue<V extends string>({
  vues,
  noms,
  choisie,
  onChoix,
  libelle,
}: {
  vues: readonly V[];
  noms: Readonly<Record<V, string>>;
  choisie: V;
  onChoix: (vue: V) => void;
  libelle: string;
}) {
  return (
    <div className="fx-vues" role="group" aria-label={libelle}>
      {vues.map((v) => (
        <BoutonSecondaire
          key={v}
          data-vue-bouton={v}
          aria-pressed={v === choisie}
          onClick={() => onChoix(v)}
        >
          {noms[v]}
        </BoutonSecondaire>
      ))}
    </div>
  );
}
