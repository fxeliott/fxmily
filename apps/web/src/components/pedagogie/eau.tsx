'use client';

import { useEffect, useRef } from 'react';

import { dessinerRonds, VIE, type Nappe } from '@/lib/pedagogie/gravure/ronds';

/**
 * The water of a strong moment answers a touch: a ring leaves from under a finger as it lifts (a finger that scrolls leaves
 * none) and from a mouse that presses or crosses it, widens and dies in 1.6 s, then nothing draws any more. Nothing before
 * the first touch: no canvas sized, no image asked for. Transparent over the still image and hidden from a screen reader ;
 * nothing at all under reduced motion, where the image is the whole of it.
 */
const DENSITE_MAX = 2;
/** At most this many rings at once, none cut short for another ; a mouse leaves a new one after this many points. */
const RONDS = 4;
const ECART_SOURIS = 90;

export function Eau({ nappe }: { nappe: Nappe }) {
  const toile = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = toile.current;
    const hote = el?.parentElement;
    if (!el || !hote) return;
    let ronds: { x: number; y: number; ne: number }[] = [];
    let image = 0;
    let encre = '';
    let dernier: { x: number; y: number } | null = null;
    const pas = (maintenant: number) => {
      image = 0;
      const x = el.getContext('2d');
      const { width, height } = el.getBoundingClientRect();
      // Motion refused while a ring lives: the water is still at once.
      const calme = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      ronds = calme ? [] : ronds.filter((r) => maintenant - r.ne < VIE * 1000);
      if (!x || width === 0) return;
      const densite = Math.min(DENSITE_MAX, window.devicePixelRatio || 1);
      const l = Math.round(width * densite);
      const h = Math.round(height * densite);
      if (el.width !== l || el.height !== h) {
        el.width = l;
        el.height = h;
      }
      x.setTransform(densite, 0, 0, densite, 0, 0);
      // The clock of a touch can be a little ahead of the one of the image: never an age below zero.
      const ages = ronds.map(({ x: rx, y, ne }) => ({
        x: rx,
        y,
        age: Math.max(0.001, (maintenant - ne) / 1000),
      }));
      dessinerRonds(x, width, height, encre, nappe, ages);
      if (ronds.length > 0) image = requestAnimationFrame(pas);
    };
    const toucher = (e: PointerEvent) => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const r = el.getBoundingClientRect();
      const p = { x: e.clientX - r.left, y: e.clientY - r.top };
      // Above the bank there is no water, nor past its end.
      if (p.y < r.height * nappe.haut || p.y > r.height * nappe.bas) return;
      if ((e.pointerType === 'mouse') === (e.type === 'pointerup')) return;
      if (e.type === 'pointermove' && dernier)
        if (Math.hypot(p.x - dernier.x, p.y - dernier.y) < ECART_SOURIS) return;
      const ici = performance.now();
      ronds = ronds.filter((v) => ici - v.ne < VIE * 1000);
      if (ronds.length >= RONDS) return;
      dernier = p;
      encre = getComputedStyle(el).getPropertyValue('--fx-bleu').trim();
      ronds = [...ronds, { ...p, ne: ici }];
      if (image === 0) image = requestAnimationFrame(pas);
    };
    const gestes = ['pointerdown', 'pointermove', 'pointerup'] as const;
    for (const geste of gestes) hote.addEventListener(geste, toucher);
    return () => {
      cancelAnimationFrame(image);
      for (const geste of gestes) hote.removeEventListener(geste, toucher);
    };
  }, [nappe]);
  return <canvas ref={toile} className="fx-moment-eau" aria-hidden="true" />;
}
