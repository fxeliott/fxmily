'use client';

import { type ButtonHTMLAttributes, useEffect, useRef } from 'react';

import { useAfterHydration } from '@/lib/hooks';

/**
 * The submit button of a guarded form of the formation (the free
 * answer and its six mounts, the self-assessment, the notion test, the simulator ; the form carries `data-fx-garde`).
 *
 * Until React has hydrated it, it is natively disabled: on a real browser a card sent by the
 * server but never hydrated took Enter, and the browser sent the form itself, in GET, the answer in the address ;
 * `aria-disabled` stops nothing there. Once hydrated, it marks its form alive (`data-fx-pret`, read by the inline recovery
 * of the layout, reprise-avant-hydratation.tsx) and takes down the recovery's notice, no longer true.
 *
 * Only this leaf reads the hydration: read by the component that holds the fields, the render
 * that follows the hydration set every controlled field back to its React state, and erased what the member had typed
 * or ticked before it.
 */
export function EnvoiGarde({
  disabled,
  children,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'>) {
  const pret = useAfterHydration();
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!pret) return;
    ref.current?.form?.setAttribute('data-fx-pret', '');
    document.querySelectorAll('.fx-reprise-avis').forEach((avis) => avis.remove());
  }, [pret]);
  return (
    <button ref={ref} type="submit" disabled={!pret || disabled} {...props}>
      {children}
    </button>
  );
}
