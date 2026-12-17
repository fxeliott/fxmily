'use client';

import { useEffect, useRef } from 'react';

import { Eau } from '@/components/pedagogie/eau';
import { ImageIllustration } from '@/components/pedagogie/plaques';
import { COPY } from '@/lib/pedagogie/copy';
import type { CouvertureServie } from '@/lib/pedagogie/illustrations';
import type { Nappe } from '@/lib/pedagogie/gravure/ronds';
import type { MomentIllustration } from '@/lib/pedagogie/media-cles';

/**
 * Where a held moment starts its reveal: once its top passes above the lower 35 % of the screen. A margin of the screen, never a
 * share of the image: an image taller than a landscape phone never shows 35 % of itself, and an observer
 * answers at the first pixel in view whatever its threshold (it reports every change of « intersecting »), so a threshold alone
 * would have played the reveal at the very bottom of the screen, or never.
 */
export const MARGE_REVELATION = '0px 0px -35% 0px';

/** The water of each moment, in shares of its height: it answers a touch (eau.tsx). */
const NAPPES: Record<MomentIllustration, Nappe> = {
  'carte-8': { haut: 0.38, bas: 1 },
  miroir: { haut: 0.5, bas: 0.82 },
};

/**
 * A strong moment of a module (card 8, the mirror): its illustration of Claude, whole, its layers revealed one
 * after the other by the sheet (formation.css, `.fx-moment`), at once under reduced motion. One image for a screen reader,
 * which hears its idea (copy.ts), never its parts.
 *
 * The sheet plays the reveal at the first paint: a moment in view at load shows it (card 8, at the head of its card). One
 * still below the fold at hydration (the mirror, under the corrections) would have played it unseen:
 * it is held (`data-revele="attente"`: its layers hidden, its ground shown) and plays once it comes into view
 * (`MARGE_REVELATION`). Without JavaScript or without IntersectionObserver nothing is held: the first paint's reveal is the
 * one, never a hidden image. The attribute is set on the element itself, outside React's render: React never writes it, so
 * never resets it ; the cleanup takes it away, so an effect played again never leaves an image held.
 * ponytail: the reveal does not wait for its files ; on a slow network a layer whose file comes after its 400 ms appears at
 * once (each layer weighs about 10 KB, fetched eagerly once hydrated).
 */
export function MomentFort({
  nom,
  illustration,
  priorite,
}: {
  nom: MomentIllustration;
  illustration: CouvertureServie;
  /** `high` for a moment at the head of its screen (card 8) ; `low` for one below the fold (the mirror). */
  priorite: 'high' | 'low';
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    el.dataset['revele'] = 'attente';
    const o = new IntersectionObserver(
      (vus) => {
        if (!vus.some((v) => v.isIntersecting)) return;
        el.dataset['revele'] = 'joue';
        o.disconnect();
      },
      { rootMargin: MARGE_REVELATION },
    );
    o.observe(el);
    return () => {
      o.disconnect();
      delete el.dataset['revele'];
    };
  }, []);
  return (
    <div
      ref={ref}
      className="fx-moment"
      data-moment={nom}
      role="img"
      aria-label={COPY[`moment.${nom}`]}
    >
      <ImageIllustration illustration={illustration} priorite={priorite} />
      <Eau nappe={NAPPES[nom]} />
    </div>
  );
}
