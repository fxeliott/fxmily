import type { ReactNode } from 'react';

import { COPY } from '@/lib/pedagogie/copy';

/**
 * A sheet over the first screen: what he may want to read, one touch away, never in his way. A popover, so the browser alone
 * opens it, closes it (Escape, a touch beside, its cross) and gives the focus back, before the page is alive and without a
 * script. Its content stays mounted: a form inside keeps its state, a confirmation of « Tes choix » opens over it.
 */
export function Feuille({
  id,
  titre,
  children,
}: {
  id: string;
  /** Its name for a screen reader ; what is seen comes from its own content. */
  titre: string;
  children: ReactNode;
}) {
  return (
    <div id={id} popover="auto" role="dialog" aria-label={titre} className="fx-ligne-feuille">
      <button
        type="button"
        className="fx-ligne-fermer"
        popoverTarget={id}
        popoverTargetAction="hide"
        aria-label={COPY['scene.loin.fermer']}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M5 5l10 10M15 5L5 15" />
        </svg>
      </button>
      <div className="fx-ligne-feuille-corps">{children}</div>
    </div>
  );
}

/** What opens a sheet: a quiet link of the text, or the row of the thread. */
export function OuvreFeuille({
  id,
  className = 'fx-ligne-lien',
  children,
}: {
  id: string;
  className?: 'fx-ligne-lien' | 'fx-ligne-risque' | 'fx-ligne-second' | 'fx-ligne-fil-lien';
  children: ReactNode;
}) {
  return (
    <button type="button" className={className} popoverTarget={id}>
      {children}
    </button>
  );
}
