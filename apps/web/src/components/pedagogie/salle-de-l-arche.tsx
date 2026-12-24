'use client';

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

import { sansAbonnement } from '@/components/pedagogie/brouillon-onglet';
import {
  creerSceneArche,
  type SceneArche,
  type VueArche,
} from '@/components/pedagogie/scene/arche-en-scene';
import { COPY } from '@/lib/pedagogie/copy';

/**
 * The room of the arch: the whole screen, one image, one thing at a time. It presents a page, it does not replace it: what
 * stands inside is mounted once, with its answers, its drafts and its sends, whether the room is open or not ; open, only
 * the screen marked `data-la` shows, over the image (formation-fin.css).
 *
 * One graphics card at a time: it is taken when the room opens, given back when it closes or when the page is left.
 */
const SceneDeLaSalle = createContext<SceneArche | null>(null);
/** The stage ; null while the room is closed, or in a page without it. */
export const useSceneArche = () => useContext(SceneDeLaSalle);
/** Whether the app is alive: before, the page is what the server wrote. */
export const useVivante = () =>
  useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );
const calme = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Less than this of the window left by the keyboard of a phone: the room takes what is left. */
const PART_AU_CLAVIER = 0.8;

export interface Fil {
  readonly n: number;
  readonly total: number;
}

export function SalleDeLArche({
  ouverte,
  ecran,
  nom,
  fil = null,
  fermer,
  className = '',
  children,
}: {
  ouverte: boolean;
  /** Names the screen shown: another one brings its words in, and the focus to its title. */
  ecran: string;
  nom: string;
  fil?: Fil | null;
  fermer: () => void;
  className?: string;
  children: ReactNode;
}) {
  const racine = useRef<HTMLDivElement>(null);
  const fond = useRef<HTMLDivElement>(null);
  const traits = useRef<SVGSVGElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const pose = useRef<HTMLDivElement>(null);
  const voile = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<SceneArche | null>(null);

  useEffect(() => {
    const [r, f, t, m, p, v] = [racine, fond, traits, main, pose, voile].map((x) => x.current);
    if (!ouverte || !r || !f || !t || !m || !p || !v) return undefined;
    // Made here, never by the page: a canvas whose card was given back can never draw again.
    const toile = document.createElement('canvas');
    f.replaceChildren(toile);
    const s = creerSceneArche(
      r as HTMLElement,
      {
        toile,
        traits: t as SVGSVGElement,
        main: m as HTMLElement,
        pose: p as HTMLElement,
        voile: v as HTMLElement,
        mots: {
          si: COPY['fin.mot-si'],
          alors: COPY['fin.mot-alors'],
          pousser: COPY['fin.pousser-moitie'],
        },
      },
      calme,
    );
    const tailles = typeof ResizeObserver === 'function' ? new ResizeObserver(s.mesure) : null;
    for (const e of [r, ...r.querySelectorAll('[data-ecran]')]) tailles?.observe(e);
    void document.fonts?.ready.then(s.mesure);
    // The keyboard of a phone covers the page without telling it.
    const vue = window.visualViewport;
    const suivre = () => {
      if (!vue) return;
      r.toggleAttribute('data-clavier', vue.height < window.innerHeight * PART_AU_CLAVIER);
      (r as HTMLElement).style.setProperty('--fx-scene-vue', `${vue.height}px`);
      (r as HTMLElement).style.setProperty('--fx-scene-vue-haut', `${vue.offsetTop}px`);
      s.mesure();
    };
    vue?.addEventListener('resize', suivre);
    vue?.addEventListener('scroll', suivre);
    setScene(s);
    return () => {
      vue?.removeEventListener('resize', suivre);
      vue?.removeEventListener('scroll', suivre);
      tailles?.disconnect();
      s.fini();
      f.replaceChildren();
      setScene(null);
    };
  }, [ouverte]);

  const sortir = useRef(fermer);
  useEffect(() => {
    sortir.current = fermer;
  });
  useEffect(() => {
    if (!ouverte) return undefined;
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) sortir.current();
    };
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, [ouverte]);

  // Another screen: its title is read first, its words come in one after the other, the image takes what they leave.
  useLayoutEffect(() => {
    const la = ouverte
      ? racine.current?.querySelector<HTMLElement>('[data-ecran][data-la]')
      : undefined;
    if (!la) return undefined;
    la.scrollTo?.(0, 0);
    scene?.mesure();
    const titre = la.querySelector<HTMLElement>('[data-titre]');
    if (titre && !la.contains(document.activeElement)) {
      titre.tabIndex = -1;
      titre.focus({ preventScroll: true });
    }
    if (!scene) return undefined;
    const mots = [...la.querySelectorAll<HTMLElement>('[data-entre]')];
    mots.forEach((e, i) => {
      e.style.opacity = '0';
      scene.horloge.vit(
        680,
        (x) => {
          e.style.opacity = x < 1 ? String(x) : '';
          e.style.transform = x < 1 ? `translateY(${((1 - x) * 18).toFixed(1)}px)` : '';
        },
        { retard: 120 + Math.min(i, 8) * 70, cle: `mot${i}` },
      );
    });
    return () =>
      mots.forEach((e, i) => {
        scene.horloge.oublie(`mot${i}`);
        e.style.opacity = '';
        e.style.transform = '';
      });
  }, [ouverte, ecran, scene]);

  return (
    <div
      ref={racine}
      className={[ouverte && 'fx-scene', 'fx-fin-salle', className].filter(Boolean).join(' ')}
      {...(ouverte
        ? { 'data-prise': '', role: 'dialog', 'aria-modal': true, 'aria-label': nom }
        : {})}
    >
      {ouverte ? (
        <div className="fx-fin-image">
          <div ref={fond} className="fx-scene-toile" aria-hidden="true" />
          <svg ref={traits} className="fx-arche-traits" aria-hidden="true" focusable="false" />
          <div ref={main} className="fx-arche-main" aria-hidden="true" />
          <div ref={voile} className="fx-fin-voile" aria-hidden="true" />
          <header className="fx-scene-fil">
            <button
              type="button"
              className="fx-scene-sortir"
              aria-label={COPY['fin.quitter']}
              onClick={fermer}
            >
              <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
                <path d="M4 4l12 12M16 4L4 16" />
              </svg>
            </button>
            <div className="fx-scene-segs" aria-hidden="true">
              {fil
                ? Array.from({ length: fil.total }, (_, i) => (
                    <span key={i} style={{ ['--p' as string]: i < fil.n ? 1 : 0 }} />
                  ))
                : null}
            </div>
            <span className="fx-scene-ou">
              {fil
                ? COPY['scene.ou']
                    .replace('{n}', String(fil.n))
                    .replace('{total}', String(fil.total))
                : ''}
            </span>
          </header>
          <div ref={pose} className="fx-scene-surface" />
        </div>
      ) : null}
      <div className="fx-fin-corps">
        <SceneDeLaSalle value={ouverte ? scene : null}>{children}</SceneDeLaSalle>
      </div>
    </div>
  );
}

/** The image follows the page: each time the view changes, never at a render that says the same. */
export function useVueArche(
  scene: SceneArche | null,
  vue: VueArche | null,
  noms: readonly string[] = [],
): void {
  const dit = vue && JSON.stringify([vue, noms]);
  useEffect(() => {
    if (!scene || !dit) return;
    const [v, n] = JSON.parse(dit) as [VueArche, string[]];
    scene.va(v, n);
  }, [scene, dit]);
}

/** The title of a screen, read first when it comes ; the page under the room has its own. */
export function TeteDEcran({ sur, titre }: { sur?: string | undefined; titre: string }) {
  return (
    <div className="fx-fin-tete">
      {sur ? (
        <p className="fx-scene-sur" data-entre="">
          {sur}
        </p>
      ) : null}
      <h2 className="fx-scene-titre" data-titre="" data-entre="">
        {titre}
      </h2>
    </div>
  );
}

/** One full button, and the second road beside it, quiet. */
export function PiedDEcran({
  principal,
  second,
}: {
  principal?: { readonly mot: string; readonly va: () => void; readonly ferme?: boolean } | null;
  second?:
    | { readonly mot: string; readonly va: () => void; readonly ferme?: boolean }
    | null
    | undefined;
}) {
  return (
    <div
      className="fx-scene-actions fx-fin-pied"
      data-calme={principal ? undefined : ''}
      data-entre=""
    >
      {principal ? (
        <button
          type="button"
          className="fx-scene-principal"
          disabled={principal.ferme === true}
          onClick={principal.va}
        >
          {principal.mot}
        </button>
      ) : null}
      {second ? (
        <button
          type="button"
          className="fx-scene-plus"
          disabled={second.ferme === true}
          onClick={second.va}
        >
          {second.mot}
        </button>
      ) : null}
    </div>
  );
}
