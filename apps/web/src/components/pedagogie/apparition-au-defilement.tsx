'use client';

import { useEffect } from 'react';

import { MARGE_REVELATION } from '@/components/pedagogie/moment-fort';

/**
 * A strong moment of the end of a module that enters as it comes into view (« Ce que tu sais faire », the mirror). It
 * draws nothing: it finds the section its heading names (`cible`, the id of that heading) and sets `data-apparition` on
 * it, outside React's render, so React never writes it nor resets it. Every word is in the page from the server's
 * render ; the sheet only lights it (formation.css, the end of a module).
 *
 * A section still below the fold once the page is alive is held (`attente`: what enters is hidden, on a screen and
 * without reduced motion only), then plays once it comes into view (`joue`, the margin of the held moments). Already in
 * view (`vue`): nothing is held nor played again, only the light of « Acquis » passes once, at once. Without
 * JavaScript, without IntersectionObserver, or under reduced motion: nothing is set, everything is simply there, still.
 * The cleanup takes the attribute away, so an effect played again never leaves a section held.
 */
export function ApparitionAuDefilement({ cible }: { cible: string }) {
  useEffect(() => {
    const section = document.getElementById(cible)?.closest('section');
    if (!section || typeof IntersectionObserver === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    if (section.getBoundingClientRect().top < window.innerHeight) {
      section.dataset['apparition'] = 'vue';
      return () => {
        delete section.dataset['apparition'];
      };
    }
    section.dataset['apparition'] = 'attente';
    const o = new IntersectionObserver(
      (vus) => {
        if (!vus.some((v) => v.isIntersecting)) return;
        section.dataset['apparition'] = 'joue';
        o.disconnect();
      },
      { rootMargin: MARGE_REVELATION },
    );
    o.observe(section);
    return () => {
      o.disconnect();
      delete section.dataset['apparition'];
    };
  }, [cible]);
  return null;
}
