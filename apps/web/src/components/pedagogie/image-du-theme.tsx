'use client';

import { useSyncExternalStore } from 'react';

/** The two themes of an illustration of Claude, each its own file. */
type ThemeIllustration = 'clair' | 'sombre';

/**
 * The theme the member sees: the class next-themes writes on <html>, dark by default, `.light` otherwise (the rule
 * of `.fx-illu` in globals.css, the one mechanism of the app's theme).
 */
export function themeVu(): ThemeIllustration {
  return document.documentElement.classList.contains('light') ? 'clair' : 'sombre';
}
// ponytail: read at each render, not followed: after a switch of theme, the images of the new one load lazily, as
// before (subscribe to the class of <html> if that wait ever shows).
const sansSuivi = () => () => undefined;
const surLeServeur = () => null;

/**
 * One image of an illustration in one theme. The image of the theme
 * shown is fetched at once: React waits for it in the view transition of « Commencer », so the poster no longer
 * enters empty, and a card that scrolls into the row has it already. The other theme's stays lazy: without a box,
 * it is never fetched. The server never knows the theme: there, and at hydration, both stay lazy, then the one
 * shown turns eager.
 */
export function ImageDuTheme({
  src,
  theme,
  partie,
  largeur,
  hauteur,
  priorite,
}: {
  src: string;
  theme: ThemeIllustration;
  partie: number | undefined;
  largeur: number;
  hauteur: number;
  priorite: 'high' | 'low' | undefined;
}) {
  const vu = useSyncExternalStore<ThemeIllustration | null>(sansSuivi, themeVu, surLeServeur);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a private course image: /_next/image would cache it for every member (W2)
    <img
      src={src}
      alt=""
      width={largeur}
      height={hauteur}
      className={`fx-illu-${theme}`}
      data-partie={partie}
      loading={vu === theme ? 'eager' : 'lazy'}
      decoding="async"
      {...(priorite ? { fetchPriority: priorite } : {})}
    />
  );
}
