'use client';

import { useState, useSyncExternalStore, type ComponentProps } from 'react';

import { Feuille } from '@/components/pedagogie/feuille';
import { useRevisionRendue } from '@/components/pedagogie/ligne-en-scene';
import { Revision } from '@/components/pedagogie/revision';
import { COPY } from '@/lib/pedagogie/copy';

const FEUILLE = 'feuille-revoir';

const suivreLaFeuille = (dire: () => void) => {
  const feuille = document.getElementById(FEUILLE);
  feuille?.addEventListener('toggle', dire);
  return () => feuille?.removeEventListener('toggle', dire);
};
/** A browser with no popover does not read the name of that state, and its sheet stands open in the page. */
const estOuverte = () => {
  try {
    return document.getElementById(FEUILLE)?.matches(':popover-open') ?? false;
  } catch {
    return true;
  }
};

/**
 * The one question of his return: its statement takes a screen, so the row says it waits and « Revoir » opens it in its
 * sheet. Shown only then: its time and its hour begin at that touch, never with the page. Answered, its correction stays in
 * the sheet, the row no longer says it waits, « Revoir » opens the correction again, and the point of the line goes out.
 */
export function RevisionEnFeuille(
  servie: Pick<ComponentProps<typeof Revision>, 'question' | 'pourquoi'>,
) {
  const ouverte = useSyncExternalStore(suivreLaFeuille, estOuverte, () => false);
  const [rendue, setRendue] = useState(false);
  useRevisionRendue(rendue);
  return (
    <>
      <div className="fx-revoir">
        <p>{COPY[rendue ? 'revoir.rendue' : 'revoir.attend']}</p>
        <button type="button" className="fx-btn fx-btn-calme" popoverTarget={FEUILLE}>
          {COPY['revoir.bouton']}
        </button>
      </div>
      <Feuille id={FEUILLE} titre={COPY['revoir.titre']}>
        <Revision {...servie} seule ouverte={ouverte} onRendue={() => setRendue(true)} />
      </Feuille>
    </>
  );
}
