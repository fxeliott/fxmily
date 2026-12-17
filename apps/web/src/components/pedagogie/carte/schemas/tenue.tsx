'use client';

import {
  useCallback,
  useEffect,
  useRef,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from 'react';

import { flushSync } from 'react-dom';

import { COPY as T } from '@/lib/pedagogie/copy';
import { deCote, departDe, type Depart } from '@/lib/pedagogie/geste';

import { useJoueALEntree } from './commun';

/**
 * A drawing held: the ruler of time under it is a handle. The member holds it (or the drawing itself) and the drawing
 * follows his finger, one for one ; at the keyboard it is a native slider. The whole drawing reads one number, `--fx-t`,
 * from 0 (its beginning) to 1 (whole), set on the root: the server, a page without a script, reduced motion, paper and a
 * drawing never reached show it whole. Once its ruler enters from below (commun.tsx), and again at « Rejouer », the ruler
 * goes back to its beginning under his eyes, then the drawing plays ; a hand that holds it stops that at once, and a
 * drawing he has already held never plays by itself. `onAvance` sets
 * what a sheet cannot compute (a mark that follows a curve).
 */
const RETOUR = 400;
const DUREE = 2000;
const PLEIN = 100;
const serre = (t: number) => Math.max(0, Math.min(1, t));
/** The way back starts and ends softly. */
const doux = (s: number) => s * s * (3 - 2 * s);

export type Avance = (t: number, racine: HTMLElement) => void;

export function Tenue({
  rejeu = 0,
  duree = DUREE,
  marge = 0,
  decritPar,
  className,
  onAvance,
  children,
}: {
  /** One more at each « Rejouer » of the plate: the drawing plays again. */
  rejeu?: number | undefined;
  /** How long it plays, in ms: longer where there are words to read on the way. */
  duree?: number | undefined;
  /** The share of the width left empty on each side of the drawing, so its mark stays under the finger. */
  marge?: number | undefined;
  /** The id of the words that say what this drawing shows: two rulers of one plate are told apart. */
  decritPar?: string | undefined;
  className?: string | undefined;
  onAvance?: Avance | undefined;
  children: ReactNode;
}) {
  const { ref: regle, joue, tour, permis } = useJoueALEntree<HTMLInputElement>();
  const racine = useRef<HTMLDivElement>(null);
  const image = useRef(0);
  const ou = useRef(1);
  /** Where a finger landed on the drawing: gone sideways it holds it, before that it may be scrolling the page. */
  const pose = useRef<Depart | null>(null);
  /** The finger that holds the drawing, and no other. */
  const doigt = useRef<number | null>(null);
  const enJeu = useRef(false);
  const touche = useRef(false);
  /** Where the drawing was, and if it was playing, before a thumb landed on its ruler. */
  const avant = useRef<{ t: number; jouait: boolean } | null>(null);
  /** A thumb on the ruler that may still be scrolling the page: what the ruler asks for waits until it holds. */
  const attente = useRef<(Depart & { t: number }) | null>(null);
  /** Two fingers are zooming, one of them on the ruler: it moves nothing until it is lifted. */
  const zoom = useRef(false);

  const avancer = useCallback(
    (t: number) => {
      ou.current = t;
      const el = racine.current;
      if (!el) return;
      el.style.setProperty('--fx-t', t.toFixed(4));
      const poignee = el.querySelector<HTMLInputElement>('.fx-tenue-regle');
      if (poignee) {
        poignee.value = String(t * PLEIN);
        poignee.setAttribute('aria-valuetext', `${Math.round(t * PLEIN)} %`);
      }
      onAvance?.(t, el);
    },
    [onAvance],
  );
  const arreter = () => {
    cancelAnimationFrame(image.current);
    enJeu.current = false;
  };
  const tenir = (t: number) => {
    arreter();
    touche.current = true;
    avancer(serre(t));
  };

  // The last playing asked for: a motion allowed again never plays it a second time.
  const partie = (joue ? tour : 0) + rejeu;
  const jouee = useRef(0);
  useEffect(() => {
    if (partie <= jouee.current) return;
    jouee.current = partie;
    if (!permis || (touche.current && rejeu === 0)) return;
    cancelAnimationFrame(image.current);
    enJeu.current = true;
    const depart = performance.now();
    const de = ou.current;
    const pas = (maintenant: number) => {
      const passe = maintenant - depart;
      const t =
        passe < RETOUR ? de * (1 - doux(serre(passe / RETOUR))) : serre((passe - RETOUR) / duree);
      avancer(t);
      enJeu.current = passe < RETOUR || t < 1;
      if (enJeu.current) image.current = requestAnimationFrame(pas);
    };
    image.current = requestAnimationFrame(pas);
  }, [partie, permis, duree, avancer, rejeu]);
  useEffect(() => () => cancelAnimationFrame(image.current), []);
  // Paper shows it whole, its marks too (they are set by the script, out of a sheet's reach) ; it stays whole after.
  useEffect(() => {
    const entier = () => {
      cancelAnimationFrame(image.current);
      enJeu.current = false;
      flushSync(() => avancer(1));
    };
    window.addEventListener('beforeprint', entier);
    return () => window.removeEventListener('beforeprint', entier);
  }, [avancer]);
  // Motion refused while it plays: the drawing is whole at once, never left on its way.
  const permisAvant = useRef(permis);
  useEffect(() => {
    if (permisAvant.current && !permis && enJeu.current) {
      cancelAnimationFrame(image.current);
      enJeu.current = false;
      avancer(1);
    }
    permisAvant.current = permis;
  }, [permis, avancer]);

  /** The drawing goes back where it was before a thumb landed on its ruler. */
  const rendre = useCallback(() => {
    if (avant.current) avancer(avant.current.jouait ? 1 : avant.current.t);
  }, [avancer]);

  // A second finger, wherever it lands, zooms the page: the first one lets go of the drawing.
  useEffect(() => {
    const second = (e: globalThis.PointerEvent) => {
      if (e.isPrimary) return;
      pose.current = null;
      doigt.current = null;
      if (!avant.current) return;
      if (attente.current) rendre();
      avant.current = null;
      attente.current = null;
      zoom.current = true;
    };
    window.addEventListener('pointerdown', second, true);
    return () => window.removeEventListener('pointerdown', second, true);
  }, [rendre]);

  const choisir = () => {
    if (attente.current) tenir(attente.current.t);
    attente.current = null;
  };
  const lacher = () => {
    pose.current = null;
    doigt.current = null;
  };
  const prendre = (e: PointerEvent<HTMLDivElement>) => {
    pose.current = null;
    doigt.current = e.pointerId;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    sousLeDoigt(e);
  };
  const sousLeDoigt = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (r.width > 0) tenir(((e.clientX - r.left) / r.width - marge) / (1 - 2 * marge));
  };
  return (
    <div
      ref={racine}
      className={className ? `fx-tenue ${className}` : 'fx-tenue'}
      data-joue={joue || (permis && rejeu > 0) ? '1' : '0'}
      style={{ '--fx-t': 1 } as CSSProperties}
    >
      <div
        className="fx-tenue-dessin"
        onPointerDown={(e) => {
          if (!e.isPrimary) return lacher();
          // A link or a button of the drawing keeps its press ; a mouse holds with its first button only.
          if (e.button !== 0 || (e.target as Element).closest('a, button, input')) return;
          if (e.pointerType === 'mouse') prendre(e);
          else pose.current = departDe(e);
        }}
        onPointerMove={(e) => {
          if (!e.isPrimary) return;
          if (pose.current && deCote(pose.current, e)) prendre(e);
          else if (doigt.current === e.pointerId) sousLeDoigt(e);
        }}
        onPointerUp={(e) => {
          if (e.isPrimary && pose.current !== null) sousLeDoigt(e);
          lacher();
        }}
        onPointerCancel={lacher}
        onLostPointerCapture={lacher}
      >
        {children}
      </div>
      <input
        ref={regle}
        className="fx-tenue-regle"
        type="range"
        min={0}
        max={PLEIN}
        step="any"
        defaultValue={PLEIN}
        autoComplete="off"
        aria-label={T['schema.tenue.regle']}
        aria-describedby={decritPar}
        aria-valuetext="100 %"
        // The page that scrolls under a thumb landed on the ruler takes the drawing back where it was.
        onPointerDown={(e) => {
          if (!e.isPrimary) return;
          zoom.current = false;
          avant.current = { t: ou.current, jouait: enJeu.current };
          attente.current = e.pointerType === 'touch' ? { ...departDe(e), t: ou.current } : null;
          arreter();
        }}
        onPointerMove={(e) => {
          if (e.isPrimary && attente.current && deCote(attente.current, e)) choisir();
        }}
        onPointerUp={(e) => {
          if (!e.isPrimary) return;
          choisir();
          avant.current = null;
          zoom.current = false;
        }}
        onPointerCancel={() => {
          rendre();
          avant.current = null;
          attente.current = null;
        }}
        // A key is never a thumb that waits.
        onKeyDown={() => {
          attente.current = null;
          zoom.current = false;
        }}
        onInput={(e) => {
          const t = Number(e.currentTarget.value) / PLEIN;
          if (!attente.current && !zoom.current) return tenir(t);
          if (attente.current) attente.current.t = t;
          e.currentTarget.value = String(ou.current * PLEIN);
        }}
      />
    </div>
  );
}
