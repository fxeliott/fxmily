'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';

import {
  creerToilesLumiere,
  DENSITE_MAX_LUMIERE,
  dessinerLumiere,
  dimensionnerLumiere,
  REGLAGES_LUMIERE,
  type ModeLumiere,
  type ReglagesLumiere,
} from '@/lib/pedagogie/gravure/lumiere';
import { COURBES } from '@/lib/pedagogie/mouvement';

/** 30 images a second at most: the lines move slowly, a phone paints half as much. */
const ECART_MS = 32;
/**
 * The light moves on its own this long after its first image on screen, then rests: under the 5 s past which a
 * movement next to a text must be able to pause (WCAG 2.2.2), so it needs no pause button.
 */
const DUREE_MS = 4000;
/** The last part of it slows down, from the living pace (one unit of time a second) to rest. */
const POSE_MS = 2000;
/** The image at rest: the one of reduced motion, the same at every visit for the same settings. */
const REPOS = 3;

/** The sheet's settling curve (« reponse »: answers at once and settles), read from its token. */
const [X1, Y1, X2, Y2] = (COURBES.reponse.match(/[\d.]+/g) ?? []).map(Number) as [
  number,
  number,
  number,
  number,
];
const bezier = (a: number, b: number, t: number) =>
  3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
/** The curve at progress `u`, its parameter found by halving (30 halvings: 1e-9). */
function reponse(u: number): number {
  let bas = 0;
  let haut = 1;
  for (let i = 0; i < 30; i += 1) {
    const t = (bas + haut) / 2;
    if (bezier(X1, X2, t) < u) bas = t;
    else haut = t;
  }
  return bezier(Y1, Y2, (bas + haut) / 2);
}
/** What the settle covers: it leaves at the living pace, and the curve leaves at the slope Y1 / X1. */
const ELAN = (POSE_MS / 1000) * (X1 / Y1);

/** The time of the light `ms` after its first image on screen: the living pace, then the settle, then rest. */
function tempsArrivee(ms: number): number {
  if (ms >= DUREE_MS) return REPOS;
  const s = Math.max(0, ms) / 1000;
  const plein = (DUREE_MS - POSE_MS) / 1000;
  if (s <= plein) return REPOS - ELAN - (plein - s);
  return REPOS - ELAN * (1 - reponse((s - plein) / (POSE_MS / 1000)));
}

/** The mode of the drawing is a token of the sheet (`--fx-dessin`), so it follows the theme like every other colour. */
function modeDe(el: Element): ModeLumiere {
  return getComputedStyle(el).getPropertyValue('--fx-dessin').trim() === 'encre'
    ? 'encre'
    : 'lumiere';
}

/**
 * The relay of a plate's voyage (`voyage` below): what the light that leaves hands to the light that lands in the same
 * commit. Emptied at the next microtask, so a relay nobody took in its commit never reaches a light mounted later.
 */
let relais: { readonly nom: string; readonly ecoule: number } | null = null;

/**
 * The living light of style A (gravure/lumiere.ts), hidden from a screen reader: it carries no meaning the page does
 * not say. From its first image on screen it moves 4 s at most, slows down and rests on the image of reduced motion ;
 * then it asks for no image any more, off screen and back or in a tab hidden and shown again (a phone's battery). It
 * is drawn still from the start under reduced motion. Its mode is read again when the theme or the contrast changes,
 * its size when its box changes ; a canvas the browser took away is drawn again.
 * `immobile`: the still image only, as under reduced motion (one light lives on a screen, the others are its image).
 * `voyage`: the name of the plate this light rides (`PlaqueQuiVoyage`, plaques.tsx). Removed while its plate carries
 * that name inline (React names the plate that leaves, in a pair, before it removes it), it leaves a relay: how far its
 * arrival had gone. The light mounted with the same `voyage` in that commit takes it and goes on from there, at rest if
 * the other one was. Without a relay, its arrival of 4 s.
 */
export function LumiereVivante({
  reglages,
  className,
  immobile = false,
  voyage,
}: {
  reglages?: Partial<ReglagesLumiere>;
  className?: string;
  immobile?: boolean;
  voyage?: string | undefined;
}) {
  const toile = useRef<HTMLCanvasElement>(null);
  // The settings are numbers given once by the page: kept in a ref, so a new object at each render starts nothing.
  const voulu = useRef<ReglagesLumiere>({ ...REGLAGES_LUMIERE, ...reglages });
  const fixe = useRef(immobile);
  // How far its arrival has gone, in ms from its first image on screen: 0 at mount, or the relay of a voyage.
  const ecoule = useRef(0);
  // One commit swaps the plates. The light that leaves runs this cleanup while React removes it, after React named its
  // plate (if the pair travels) ; the light that lands runs this effect before React names its own plate.
  useLayoutEffect(() => {
    if (!voyage) return;
    if (relais?.nom === voyage) {
      ecoule.current = relais.ecoule;
      relais = null;
    }
    const el = toile.current;
    return () => {
      for (let n = el?.parentElement; n; n = n.parentElement) {
        if (n.style.viewTransitionName === voyage) {
          const depose = { nom: voyage, ecoule: ecoule.current };
          relais = depose;
          queueMicrotask(() => {
            if (relais === depose) relais = null;
          });
          return;
        }
      }
    };
  }, [voyage]);
  useEffect(() => {
    const el = toile.current;
    const x = el?.getContext('2d');
    if (!el || !x) return;
    const r = voulu.current;
    const toiles = creerToilesLumiere(() => document.createElement('canvas'));
    const reduit = window.matchMedia('(prefers-reduced-motion: reduce)');
    // a still canvas behaves as under reduced motion: its image at rest, never a loop
    const mouvementReduit = {
      get matches() {
        return fixe.current || reduit.matches;
      },
    };
    let mode = modeDe(el);
    let taille = { l: 0, h: 0, densite: 1 };
    let vu = false;
    let image = 0;
    let derniere = -Infinity;
    // The clock of this light alone: the time of its first image on screen, and how long ago that was. Time hidden
    // (a tab, off screen) counts: it never moves past 4 s after it began, and comes back at rest after them. A light
    // that took a relay starts its clock where the one that left was.
    let debut = -1;
    const temps = () => (mouvementReduit.matches ? REPOS : tempsArrivee(ecoule.current));
    const dessiner = () => {
      if (taille.l === 0 || taille.h === 0) return;
      dessinerLumiere(x, toiles, taille.l, taille.h, taille.densite, mode, r, temps());
    };
    const boucle = (maintenant: number) => {
      image = 0;
      if (!vu || mouvementReduit.matches) return;
      if (debut < 0) debut = maintenant - ecoule.current;
      ecoule.current = maintenant - debut;
      // at rest: its last image, and no image is asked for any more
      if (ecoule.current >= DUREE_MS) return dessiner();
      if (maintenant - derniere >= ECART_MS) {
        derniere = maintenant;
        dessiner();
      }
      image = requestAnimationFrame(boucle);
    };
    const lancer = () => {
      if (image !== 0 || !vu || mouvementReduit.matches || ecoule.current >= DUREE_MS) return;
      image = requestAnimationFrame(boucle);
    };
    const mesurer = () => {
      const b = el.getBoundingClientRect();
      const densite = Math.min(DENSITE_MAX_LUMIERE, window.devicePixelRatio || 1);
      taille = { l: b.width, h: b.height, densite };
      const w = Math.max(1, Math.round(b.width * densite));
      const hh = Math.max(1, Math.round(b.height * densite));
      if (el.width !== w) el.width = w;
      if (el.height !== hh) el.height = hh;
      dimensionnerLumiere(toiles, b.width, b.height, densite);
      dessiner();
    };
    const recolorer = () => {
      mode = modeDe(el);
      dessiner();
    };
    const changerMouvement = () => {
      dessiner();
      lancer();
    };
    const tailles = new ResizeObserver(mesurer);
    tailles.observe(el);
    const theme = new MutationObserver(recolorer);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    const vue = new IntersectionObserver((e) => {
      vu = e.some((v) => v.isIntersecting);
      lancer();
    });
    vue.observe(el);
    const contraste = window.matchMedia('(prefers-contrast: more)');
    contraste.addEventListener('change', recolorer);
    reduit.addEventListener('change', changerMouvement);
    // The browser gave the canvas back after taking it away (a tab hidden for long).
    el.addEventListener('contextrestored', dessiner);
    return () => {
      cancelAnimationFrame(image);
      tailles.disconnect();
      theme.disconnect();
      vue.disconnect();
      contraste.removeEventListener('change', recolorer);
      reduit.removeEventListener('change', changerMouvement);
      el.removeEventListener('contextrestored', dessiner);
    };
  }, []);
  return (
    <canvas
      ref={toile}
      className={className ? `fx-lumiere ${className}` : 'fx-lumiere'}
      aria-hidden="true"
      data-immobile={immobile ? '' : undefined}
    />
  );
}
