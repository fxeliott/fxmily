'use client';

import { useEffect, useRef } from 'react';

import { COPY } from '@/lib/pedagogie/copy';

/**
 * The logo of the app, its FX (product decision), as the formation's signature
 *. The paths are the trace of `public/logo.png`, never redrawn by hand: each straight edge fitted
 * on the image's own pixels, the vertices at their crossings (overlap 0.991 with the PNG ; a vertex moved by 6 px falls to
 * 0.976 ; measured by tracing and comparison scripts kept outside the repository). The long stroke of the X rises at 47.6 degrees and the
 * three cuts of the F follow it: that slope is the one the reveal draws.
 *
 * With `revelation`, it is revealed once along that slope when it comes into view: the mirror sits under the corrections,
 * so a reveal played at load was over before the member scrolled down to it. The server draws it whole ;
 * once the page is alive, a logo still off screen waits hidden (`data-fx-etat="attente"`), then the mask sweeps as it enters
 * (`"revelee"`, formation.css among the marked edges, 800 ms). A logo already on screen stays whole: no letter ever vanishes
 * in front of him. No script, no IntersectionObserver, or reduced motion: it is simply there. One name for the reader of the
 * screen, the brand's, never the letters one by one. No band of light: his blue is kept for what the member decides on a
 * chart, never for the brand nor for the end of a module (product decision).
 */
export const CHEMINS_FX = [
  'M0.00 16.00 A16.00 16.00 0 0 1 16.00 0.00 L236.94 0.00 L189.56 52.00 L0.00 52.00 Z',
  'M0.00 122.00 L157.58 122.00 L113.36 172.00 L51.00 172.00 L51.00 258.85 L0.00 320.38 Z',
  'M41.56 324.00 L337.14 0.00 L408.12 0.00 L252.92 169.20 L405.38 324.00 L333.80 324.00 L218.05 207.22 L110.93 324.00 Z',
] as const;
export const CADRE_FX = '0 0 408.12 324';

export function SignatureFx({ revelation = false }: { revelation?: boolean }) {
  const signature = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = signature.current;
    if (!revelation || !el || typeof IntersectionObserver === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const { top, bottom } = el.getBoundingClientRect();
    if (bottom > 0 && top < window.innerHeight) return;
    el.dataset.fxEtat = 'attente';
    const observateur = new IntersectionObserver(
      (entrees) => {
        if (!entrees.some((e) => e.isIntersecting)) return;
        el.dataset.fxEtat = 'revelee';
        observateur.disconnect();
      },
      { rootMargin: '0px 0px -15% 0px' },
    );
    observateur.observe(el);
    // Undone before it entered: never leave it hidden for good, with no one left to reveal it.
    return () => {
      observateur.disconnect();
      if (el.dataset.fxEtat === 'attente') delete el.dataset.fxEtat;
    };
  }, [revelation]);

  return (
    <span
      ref={signature}
      className="fx-signature"
      data-fx-revelable={revelation ? '' : undefined}
      role="img"
      aria-label={COPY['marque.nom']}
    >
      <svg
        className="fx-signature-lettres"
        viewBox={CADRE_FX}
        fill="currentColor"
        aria-hidden="true"
        focusable="false"
      >
        {CHEMINS_FX.map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
    </span>
  );
}
