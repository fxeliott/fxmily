'use client';

import Link from 'next/link';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from 'react';

import {
  garderBrouillon,
  lireBrouillon,
  sansAbonnement,
} from '@/components/pedagogie/brouillon-onglet';
import { allegement, creerCordes, type Finesse } from '@/components/pedagogie/scene/acteurs/cordes';
import { creerHorloge } from '@/components/pedagogie/scene/horloge';
import {
  mettreLaCertitude,
  type Pose,
  type Regie,
  type Reponses,
  type Tendre,
} from '@/components/pedagogie/scene/mise-en-scene';
import { COPY } from '@/lib/pedagogie/copy';
import type { LieuDuGraphique } from '@/lib/pedagogie/lieux';

/**
 * The room of a question: one question a screen, the whole screen, its image made of strings (scene/acteurs/cordes.ts).
 *
 * It presents a form, it does not replace it: the questions, their options and their certitudes stay the same native radios
 * and buttons, in the same order, whatever the room does. Read without the script, the page says everything, one question
 * under the other. A line of script, first in the room, gives it the screen before the first image ; if the app never comes
 * alive, it gives the page back.
 */
const DELAI_SANS_VIE_MS = 15_000;
const PRISE = `(function(s){var a=s.parentNode;a.setAttribute('data-prise','');setTimeout(function(){a.hasAttribute('data-vivante')||a.removeAttribute('data-prise')},${DELAI_SANS_VIE_MS})})(document.currentScript)`;
/** Nothing plays but a string that trembles: painted this often, half as often on a slow device. */
const SOUFFLE_MS = 32;
/** The speed is read over the last images that moved: a device that slows down in the middle of a question is seen too. */
const IMAGES_MESUREES = 24;
/** While the page comes alive every device is slow: nothing is read of it. */
const OUVERTURE_MS = 900;
/** The words of a screen, from the largest that hold in it. */
const LETTRES = ['gros', 'moyen', 'fin'] as const;

const calme = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const RegieDeLaSalle = createContext<Regie | null>(null);
/** The stage of the room ; null while there is none (a page without its script, a question asked inside another page). */
export const useRegie = () => useContext(RegieDeLaSalle);
/** Whether the app is alive: before, the page is what the server wrote. */
export const useVivante = () =>
  useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );

function Croix() {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      <path d="M4 4l12 12M16 4L4 16" />
    </svg>
  );
}

export interface Fil {
  /** One piece a question, done or not ; none, no thread. */
  readonly faits: readonly boolean[];
  /** « 3 sur 12 » ; empty, nothing. */
  readonly ou: string;
  /** All of them together, one touch away. */
  readonly toutes?: (() => void) | undefined;
}
const SANS_FIL: Fil = { faits: [], ou: '' };

export function Salle({
  vue,
  fil = SANS_FIL,
  sortie,
  noms = null,
  dialogue,
  children,
}: {
  /** Names the screen shown: another one brings its words in, and the focus to its title. */
  vue: string;
  fil?: Fil;
  /** Where the cross leads: out of the room, by an address or by a gesture. */
  sortie: string | (() => void);
  /** What stands on the image: the names of the places and of the levels. */
  noms?: ReactNode;
  /** The room opens over a page already read (his corrections): a dialog, named. */
  dialogue?: string | undefined;
  children: ReactNode;
}) {
  const vivante = useVivante();
  const racine = useRef<HTMLDivElement>(null);
  const dessin = useRef<SVGSVGElement>(null);
  const halo = useRef<HTMLDivElement>(null);
  const [regie, setRegie] = useState<Regie | null>(null);
  const sale = useRef(true);

  /** The largest letters that hold: a long question never hides its last answer under the fold if smaller ones show it. */
  const ajuster = useCallback(() => {
    const r = racine.current;
    const la = r?.querySelector<HTMLElement>('.fx-q-ecran[data-la]');
    if (!r || !la) return;
    for (const t of LETTRES) {
      r.dataset['lettres'] = t;
      if (la.scrollHeight <= la.clientHeight + 1) break;
    }
    sale.current = true;
  }, []);

  useEffect(() => {
    const [r, s] = [racine.current, dessin.current];
    if (!vivante || !r || !s) return undefined;
    const horloge = creerHorloge(calme);
    let finesse: Finesse = 0;
    const cordes = creerCordes(s, horloge, calme, () => finesse);
    const poses = new Map<HTMLElement, () => Pose | null>();
    let regard: (() => readonly [number, number]) | null = null;
    let bord = { left: 0, top: 0 };
    const boite = (e: Element) => {
      const b = e.getBoundingClientRect();
      return { x: b.left - bord.left, y: b.top - bord.top, l: b.width, h: b.height };
    };
    const lu: Regie = {
      horloge,
      cordes,
      boite,
      place(e, lieu) {
        sale.current = true;
        if (lieu) return void poses.set(e, lieu);
        poses.delete(e);
        e.style.visibility = 'hidden';
      },
      segment(i) {
        const e = r.querySelectorAll('.fx-scene-segs > *')[i];
        if (!e) return null;
        const b = boite(e);
        return b.l > 0 ? { x0: b.x + 1, x1: b.x + b.l - 1, y: b.y + b.h / 2 } : null;
      },
      calme,
      regarde: (lieu) => {
        regard = lieu;
      },
    };
    let [image, zero, avant, peinte] = [0, NaN, 0, 0];
    const ecarts: number[] = [];
    const vu = { x: NaN, y: NaN };
    const peindre = (t: number, dt: number) => {
      bord = r.getBoundingClientRect();
      cordes.peins(t, dt);
      for (const [e, lieu] of poses) {
        const p = lieu();
        e.style.visibility = p && p[2] > 0.01 ? 'visible' : 'hidden';
        if (!p) continue;
        e.style.opacity = p[2] >= 1 ? '' : p[2].toFixed(3);
        e.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px) translate(-50%, -50%)`;
      }
      const [l, h] = [r.clientWidth, r.clientHeight];
      const [x, y] = regard?.() ?? [l / 2, h * 0.34];
      const pas = calme() || Number.isNaN(vu.x) ? 1 : 1 - Math.exp(-dt / 260);
      vu.x = Number.isNaN(vu.x) ? x : vu.x + (x - vu.x) * pas;
      vu.y = Number.isNaN(vu.y) ? y : vu.y + (y - vu.y) * pas;
      if (halo.current)
        halo.current.style.transform = `translate(${vu.x.toFixed(1)}px, ${vu.y.toFixed(1)}px) scale(${l > 900 ? 1.3 : 0.85})`; // prettier-ignore
      return Math.abs(x - vu.x) + Math.abs(y - vu.y) > 1;
    };
    const boucle = (maintenant: number) => {
      if (Number.isNaN(zero)) zero = maintenant;
      const t = maintenant - zero;
      const bouge = !horloge.repos() || sale.current;
      sale.current = false;
      horloge.avance(t);
      const souffle = cordes.vivant() && t - peinte >= SOUFFLE_MS * (1 + finesse);
      if (bouge || souffle) {
        const dt = Math.min(64, Math.max(0, t - peinte));
        peinte = t;
        if (peindre(t, dt)) sale.current = true;
        // Two images in a row while something moves: what this device needs for one. Once lighter, it stays so: a drawing
        // that came and went between the two would be seen.
        if (bouge && t > OUVERTURE_MS && t - avant < 400) {
          ecarts.push(t - avant);
          if (ecarts.length > IMAGES_MESUREES) ecarts.shift();
          finesse = Math.max(finesse, allegement(ecarts)) as Finesse;
          r.dataset['finesse'] = String(finesse);
        }
      }
      avant = t;
      image = requestAnimationFrame(boucle);
    };
    image = requestAnimationFrame(boucle);
    const salir = () => {
      sale.current = true;
    };
    r.addEventListener('scroll', salir, { capture: true, passive: true });
    // The ring of the keyboard is seen while the keyboard is used, in every browser.
    const clavier = (e: Event) => r.toggleAttribute('data-clavier', e.type === 'keydown');
    r.addEventListener('keydown', clavier, true);
    r.addEventListener('pointerdown', clavier, true);
    const tailles = typeof ResizeObserver === 'function' ? new ResizeObserver(ajuster) : null;
    tailles?.observe(r);
    void document.fonts?.ready.then(ajuster);
    setRegie(lu);
    return () => {
      cancelAnimationFrame(image);
      tailles?.disconnect();
      r.removeEventListener('scroll', salir, { capture: true });
      r.removeEventListener('keydown', clavier, true);
      r.removeEventListener('pointerdown', clavier, true);
      s.replaceChildren();
      setRegie(null);
    };
  }, [vivante, ajuster]);

  // Another screen: its letters find their size, its words come in, its title is read first.
  const precedente = useRef<string | null>(null);
  useLayoutEffect(() => {
    const r = racine.current;
    if (!vivante || !r) return undefined;
    ajuster();
    const la = r.querySelector<HTMLElement>('.fx-q-ecran[data-la]');
    const change = precedente.current !== null && precedente.current !== vue;
    const premiere = precedente.current === null;
    precedente.current = vue;
    if (!la || !(change || (premiere && dialogue))) return undefined;
    la.scrollTo?.(0, 0);
    const titre = la.querySelector<HTMLElement>('[data-titre], .fx-question-libelle');
    if (titre) {
      titre.tabIndex = -1;
      titre.focus({ preventScroll: true });
    }
    if (!regie) return undefined;
    const mots = [...la.querySelectorAll<HTMLElement>('[data-entre]')];
    mots.forEach((e, i) => {
      e.style.opacity = '0';
      const jouer = (x: number) => {
        e.style.opacity = x < 1 ? String(x) : '';
        e.style.transform = x < 1 ? `translateY(${(1 - x) * 18}px)` : '';
      };
      regie.horloge.vit(640, jouer, { retard: 80 + Math.min(i, 9) * 42, cle: `mot${i}` });
    });
    return () => {
      for (const [i, e] of mots.entries()) {
        regie.horloge.oublie(`mot${i}`);
        e.style.opacity = '';
        e.style.transform = '';
      }
    };
  }, [vivante, vue, regie, ajuster, dialogue]);

  const croix = {
    className: 'fx-scene-sortir',
    'aria-label': COPY[dialogue ? 'scene.loin.fermer' : 'salle.quitter'],
  };
  return (
    <div
      ref={racine}
      className="fx-scene fx-salle"
      data-prise={vivante ? '' : undefined}
      data-vivante={vivante ? '' : undefined}
      {...(dialogue ? { role: 'dialog', 'aria-modal': true, 'aria-label': dialogue } : {})}
      suppressHydrationWarning
    >
      {vivante ? null : <script dangerouslySetInnerHTML={{ __html: PRISE }} />}
      <div ref={halo} className="fx-scene-halo" aria-hidden="true" />
      <header className="fx-scene-fil fx-q-fil">
        {typeof sortie === 'string' ? (
          <Link href={sortie} {...croix}>
            <Croix />
          </Link>
        ) : (
          <button type="button" onClick={sortie} {...croix}>
            <Croix />
          </button>
        )}
        <div className="fx-scene-segs" aria-hidden="true">
          {fil.faits.map((fait, i) => (
            <span key={i} style={{ ['--p' as string]: fait ? 1 : 0 }} />
          ))}
        </div>
        {fil.toutes ? (
          <button
            type="button"
            className="fx-scene-ou"
            aria-label={`${fil.ou}. ${COPY['salle.toutes']}`}
            onClick={fil.toutes}
          >
            {fil.ou}
            <svg viewBox="0 0 16 14" width="16" height="14" aria-hidden="true">
              <path d="M1 2h14M1 7h14M1 12h14" />
            </svg>
          </button>
        ) : (
          <span className="fx-scene-ou">{fil.ou}</span>
        )}
      </header>
      <RegieDeLaSalle value={regie}>
        <div className="fx-q-corps">{children}</div>
        <div className="fx-scene-surface fx-q-surface">{noms}</div>
      </RegieDeLaSalle>
      <svg ref={dessin} className="fx-q-dessin" aria-hidden="true" focusable="false" />
    </div>
  );
}

/** What the strings need of the question on screen, read in its own markup. */
export function reponsesDe(racine: Element, lieux: readonly LieuDuGraphique[] | null): Reponses {
  const rangs = new Map<number, HTMLElement>();
  for (const e of racine.querySelectorAll<HTMLElement>('[data-rang]'))
    rangs.set(Number(e.dataset['rang']), e);
  return { racine, rangs, lieux };
}

/** A gesture of the hand, never the keyboard's own click on a radio it only walks over. */
export const parLaMain = (e: { readonly detail: number }) => e.detail > 0;

/** The time he has to take the light back before the next screen comes. */
export const ATTENTE_REPRISE_MS = 1050;

/**
 * « À quel point en es-tu sûr ? » under the hand: he slides the light along the zone and lets go over a word, or touches the
 * word. The words stay the radios or the buttons they are ; this only tells them which one he took, then waits a moment.
 */
export function useTendre({
  actif,
  zone,
  reponses,
  k,
  valeur,
  choisir,
  ensuite,
}: {
  actif: boolean;
  zone: RefObject<HTMLElement | null>;
  reponses: () => Reponses | null;
  k: number | null;
  /** The word already taken, by its rank ; -1, none. */
  valeur: number;
  choisir: (n: number) => void;
  /** He let go, and did not take it back. */
  ensuite: (n: number) => void;
}): void {
  const regie = useRegie();
  const suites = useRef({ reponses, choisir, ensuite, valeur });
  useEffect(() => {
    suites.current = { reponses, choisir, ensuite, valeur };
  });
  const tendre = useRef<Tendre | null>(null);
  const main = useRef(false);
  useEffect(() => {
    const z = zone.current?.querySelector<HTMLElement>('[data-tendre]');
    const q = suites.current.reponses();
    if (!actif || !regie || !z || !q || k === null) return undefined;
    const mots = [...z.children] as HTMLElement[];
    const t = mettreLaCertitude(regie, q, k, z, mots, suites.current.valeur);
    tendre.current = t;
    let sous = -1;
    const vif = (n: number) => {
      if (n !== sous) navigator.vibrate?.(8);
      sous = n;
      mots.forEach((e, i) => e.toggleAttribute('data-vif', i === n));
    };
    const x = (e: PointerEvent) => e.clientX - z.closest('.fx-salle')!.getBoundingClientRect().left;
    const prend = (e: PointerEvent) => {
      if (e.button !== 0 || !e.isPrimary) return;
      regie.horloge.oublie('suite');
      main.current = true;
      z.setPointerCapture?.(e.pointerId);
      z.toggleAttribute('data-tenue', true);
      vif(t.tiens(x(e)));
    };
    const tire = (e: PointerEvent) => {
      if (main.current && z.hasAttribute('data-tenue')) vif(t.tiens(x(e)));
    };
    const lache = (e: PointerEvent) => {
      if (!z.hasAttribute('data-tenue')) return;
      z.removeAttribute('data-tenue');
      const n = e.type === 'pointerup' ? t.tiens(x(e)) : suites.current.valeur;
      if (n < 0) return t.pose(0);
      t.pose(n);
      vif(n);
      if (e.type !== 'pointerup') return;
      suites.current.choisir(n);
      regie.horloge.attends(ATTENTE_REPRISE_MS, () => suites.current.ensuite(n), 'suite');
    };
    // A button would send at once ; under the hand, he has the time to take it back.
    const clic = (e: MouseEvent) => {
      if (!main.current || !parLaMain(e)) return;
      main.current = false;
      if ((e.target as Element).closest('button')) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const vise = (e: FocusEvent) => {
      const n = mots.findIndex((m) => m.contains(e.target as Node));
      if (
        n >= 0 &&
        (e.target as Element).matches(':focus-visible') &&
        e.target instanceof HTMLButtonElement
      ) {
        // prettier-ignore
        t.pose(n);
        vif(n);
      }
    };
    z.addEventListener('pointerdown', prend);
    z.addEventListener('pointermove', tire);
    z.addEventListener('pointerup', lache);
    z.addEventListener('pointercancel', lache);
    z.addEventListener('click', clic, true);
    z.addEventListener('focusin', vise);
    return () => {
      z.removeEventListener('pointerdown', prend);
      z.removeEventListener('pointermove', tire);
      z.removeEventListener('pointerup', lache);
      z.removeEventListener('pointercancel', lache);
      z.removeEventListener('click', clic, true);
      z.removeEventListener('focusin', vise);
      mots.forEach((e) => e.removeAttribute('data-vif'));
      regie.horloge.oublie('suite');
      main.current = false;
      tendre.current = null;
      t.fini();
    };
  }, [actif, regie, zone, k]);
  // Taken by the keyboard: the light goes to the word.
  useEffect(() => {
    if (actif && valeur >= 0 && !main.current) tendre.current?.pose(valeur);
  }, [actif, valeur, regie]);
}

/** « Fais glisser la lumière... »: the first two times of this tab, then never again. */
const CLE_LUMIERE = 'fx-lumiere-vue';
const FOIS = 2;
export function IndiceDeLaLumiere() {
  const [vues] = useState(() =>
    typeof window === 'undefined' ? FOIS : Number(lireBrouillon(CLE_LUMIERE) ?? 0),
  );
  useEffect(() => {
    if (vues < FOIS) garderBrouillon(CLE_LUMIERE, String(vues + 1));
  }, [vues]);
  return vues < FOIS ? (
    <p className="fx-q-indice" data-entre="">
      {COPY['salle.lumiere']}
    </p>
  ) : null;
}

/** The second road of a screen, over the image: a sheet that slides from its edge, read then closed. */
export function Feuille({
  titre,
  ouverte,
  fermer,
  children,
}: {
  titre: string;
  ouverte: boolean;
  fermer: () => void;
  children: ReactNode;
}) {
  const feuille = useRef<HTMLDivElement>(null);
  const rend = useRef<Element | null>(null);
  useEffect(() => {
    if (!ouverte) return undefined;
    rend.current = document.activeElement;
    feuille.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    const surTouche = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      fermer();
    };
    window.addEventListener('keydown', surTouche, true);
    return () => {
      window.removeEventListener('keydown', surTouche, true);
      if (rend.current instanceof HTMLElement) rend.current.focus({ preventScroll: true });
    };
  }, [ouverte, fermer]);
  return (
    <>
      <div
        className="fx-q-ombre"
        data-ouvert={ouverte ? '' : undefined}
        aria-hidden="true"
        onClick={fermer}
      />
      <div
        ref={feuille}
        className="fx-scene-loin fx-q-feuille"
        role="dialog"
        aria-modal="true"
        aria-label={titre}
        data-ouvert={ouverte ? '' : undefined}
        inert={!ouverte}
      >
        <div className="fx-scene-loin-tete">
          <span aria-hidden="true">{titre}</span>
          <button
            type="button"
            className="fx-scene-loin-fermer"
            aria-label={COPY['scene.loin.fermer']}
            onClick={fermer}
          >
            <Croix />
          </button>
        </div>
        <div className="fx-q-feuille-corps">{children}</div>
      </div>
    </>
  );
}
