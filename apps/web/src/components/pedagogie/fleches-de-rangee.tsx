'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useSyncExternalStore, type FocusEvent } from 'react';

import { COPY } from '@/lib/pedagogie/copy';

/** Where the row stands, as one stable string for React: its two ends, and whether it overflows at all. */
type Bords = 'serveur' | 'absente' | `${0 | 1}${0 | 1}${0 | 1}`;

function lireBords(rangee: HTMLElement | null): Bords {
  if (!rangee) return 'absente';
  const max = rangee.scrollWidth - rangee.clientWidth;
  const debut = rangee.scrollLeft <= 1 ? 1 : 0;
  const fin = rangee.scrollLeft >= max - 1 ? 1 : 0;
  return `${debut}${fin}${max > 1 ? 1 : 0}`;
}

/**
 * At a desk the row « Ton parcours » scrolls sideways (cards of 272
 * px, one stop per card) ; measured at 1280 px it showed three modules and a half, nothing said there were more (a thin
 * bar, no arrow), and the mouse could not reach modules 4 to 7. Two round buttons beside the title move it by its visible
 * width, each disabled at its end ; the row stays a list, the keyboard reaches both buttons. Rendered disabled by the
 * server (they need the script), shown at a desk only (formation.css: the route is a column on the phone). A row that does
 * not overflow hides them.
 */
export function FlechesDeRangee({ cible }: { cible: string }) {
  const abonner = useCallback(
    (prevenir: () => void) => {
      const rangee = document.getElementById(cible);
      if (!rangee) return () => {};
      rangee.addEventListener('scroll', prevenir, { passive: true });
      window.addEventListener('resize', prevenir);
      const taille = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(prevenir);
      taille?.observe(rangee);
      return () => {
        rangee.removeEventListener('scroll', prevenir);
        window.removeEventListener('resize', prevenir);
        taille?.disconnect();
      };
    },
    [cible],
  );
  const bords = useSyncExternalStore<Bords>(
    abonner,
    () => lireBords(document.getElementById(cible)),
    () => 'serveur',
  );
  const pret = bords !== 'serveur' && bords !== 'absente';
  const deborde = pret && bords[2] === '1';
  const precedent = useRef<HTMLButtonElement>(null);
  const suivant = useRef<HTMLButtonElement>(null);
  const presse = useRef<{ readonly sens: 1 | -1; readonly focus: boolean } | null>(null);
  // The arrow pressed reaches its end and turns disabled ; its focus would fall to the page (the
  // browser moves it to the body), so it goes to the other arrow, the one that still moves the row. Only when the arrow
  // held the focus at the press (a mouse click in Safari never focuses a button, nothing to move).
  useEffect(() => {
    const p = presse.current;
    if (!p) return;
    const [bouton, autre] = p.sens === 1 ? [suivant, precedent] : [precedent, suivant];
    if (!bouton.current?.disabled) return;
    presse.current = null;
    const actif = document.activeElement;
    if (p.focus && (actif === bouton.current || actif === document.body || actif === null))
      autre.current?.focus();
  }, [bords]);
  // The arrow left while it still moves the row (a click elsewhere): the press is over, a later scroll to
  // the end (the wheel) must not pull the focus back. A blur because it turned disabled keeps it.
  const quitter = (e: FocusEvent<HTMLButtonElement>) => {
    if (!e.currentTarget.disabled) presse.current = null;
  };
  const defiler = (sens: 1 | -1, bouton: HTMLButtonElement) => {
    const rangee = document.getElementById(cible);
    if (!rangee) return;
    presse.current = { sens, focus: document.activeElement === bouton };
    const calme = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    // The visible width less 64 px, so the card cut at the edge comes in whole (the snap of each card does the rest).
    rangee.scrollBy({
      left: sens * Math.max(rangee.clientWidth - 64, 200),
      behavior: calme ? 'auto' : 'smooth',
    });
  };
  return (
    <div className="fx-route-fleches" hidden={pret && !deborde}>
      <button
        ref={precedent}
        type="button"
        className="fx-route-fleche"
        aria-controls={cible}
        aria-label={COPY['rail.precedents']}
        disabled={!deborde || bords[0] === '1'}
        onClick={(e) => defiler(-1, e.currentTarget)}
        onBlur={quitter}
      >
        <ChevronLeft aria-hidden="true" strokeWidth={2} />
      </button>
      <button
        ref={suivant}
        type="button"
        className="fx-route-fleche"
        aria-controls={cible}
        aria-label={COPY['rail.suivants']}
        disabled={!deborde || bords[1] === '1'}
        onClick={(e) => defiler(1, e.currentTarget)}
        onBlur={quitter}
      >
        <ChevronRight aria-hidden="true" strokeWidth={2} />
      </button>
    </div>
  );
}
