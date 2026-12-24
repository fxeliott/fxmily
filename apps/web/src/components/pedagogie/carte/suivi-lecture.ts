import { type RefObject, useEffect } from 'react';

import { creerMesureCarte, type EvenementCarte } from '@/lib/pedagogie/mesure-carte';
import type { Suivi, Trace } from '@/lib/pedagogie/traces';
import { ADRESSE_GESTE } from '@/lib/pedagogie/vue-parcours';

/**
 * The measure of a card read, wired to the browser (the rules live in `mesure-carte.ts`, pure). The words
 * shown to the member promise what is kept: how long each card stays on screen (counting stops after five minutes
 * without a gesture), how far he scrolls and whether he goes back up ; never the movements of his mouse, nor where he
 * clicks or touches, nor what he does in his other tabs.
 *
 * So the gestures listened to are a closed list, and none of them is kept: they only close or reopen a slice. A
 * listener of movement (`mousemove`, `pointermove`) is refused by a test on the list of listeners set.
 */
export const GESTES = ['pointerdown', 'touchstart', 'keydown', 'scroll'] as const;
/** The rank of a block of the card, from 1, in the order of its body. */
export const ATTRIBUT_BLOC = 'data-bloc';
/**
 * The shares of a block the observer tells. Half of it is the rule ; a block taller than the screen shows less, whatever
 * he reads: it counts once it fills half the screen. Each share is half of the one above, so one of them always falls
 * between the share that fills half the screen and the share that fills it, up to 32 screens.
 */
const SEUILS = [0.03125, 0.0625, 0.125, 0.25, 0.5];
/** How often an open slice is checked for five minutes without a gesture, so it leaves while the page is alive. */
const TIC_MS = 30_000;

/**
 * Marks each block rendered in the body of a card with its rank. The blocks are the direct children of the body:
 * the stylesheet spaces and widens them by that relation (`.fx-carte-corps > .fx-analogie`), so no wrapper is added
 * around them, and the blocks' own components are not touched. `lesquels` keeps some of them only (the questions of a
 * test, `suivi-ecran.tsx`).
 */
export function marquerBlocs(corps: HTMLElement | null, lesquels = '*'): void {
  if (!corps) return;
  Array.from(corps.children)
    .filter((bloc) => bloc.matches(lesquels))
    .forEach((bloc, i) => bloc.setAttribute(ATTRIBUT_BLOC, String(i + 1)));
}

/** His reading still behind its closed fold (carte-lecon.tsx): on the screen there is its button, nothing to read. */
const pliee = (bloc: Element): boolean =>
  bloc.classList.contains('fx-carte-lecture') && bloc.querySelector('details:not([open])') !== null;

/** Seen: by half, or filling half the screen when the block is taller than it. */
function vu(e: IntersectionObserverEntry): boolean {
  if (!e.isIntersecting || pliee(e.target)) return false;
  const ecran = e.rootBounds?.height ?? window.innerHeight;
  return e.intersectionRatio >= 0.5 || e.intersectionRatio * e.target.clientHeight >= ecran / 2;
}

/**
 * One try, never awaited, never shown: the page is leaving, a failure changes nothing on the screen and the slice is
 * lost. `keepalive` lets the request finish after the page is gone.
 */
export function envoyerTrace(trace: Trace): void {
  try {
    void fetch(ADRESSE_GESTE, {
      method: 'POST',
      keepalive: true,
      body: JSON.stringify({ trace }),
    }).catch(() => undefined);
  } catch {
    // A browser without `fetch`: nothing is measured, nothing is said.
  }
}

export interface SuiviLecture {
  readonly corps: HTMLElement;
  readonly unitKey: string;
  /** A card by default (`mesure-carte.ts`). */
  readonly kind?: 'carte' | 'ecran' | undefined;
  /** The form his words announce ; without it a card is sent in the first one, an `ecran` in the one it was born with. */
  readonly forme?: 1 | 2 | undefined;
  /** An `ecran` only: his answers are leaving, or left (`mesure-carte.ts`). */
  readonly envoyee?: (() => boolean) | undefined;
  readonly envoyer?: ((trace: Trace) => void) | undefined;
  readonly horloge?: (() => number) | undefined;
}

/** Sets the follow-up of one card on its marked body ; returns what takes it down. */
export function poserSuiviLecture({
  corps,
  unitKey,
  kind,
  forme = kind === 'ecran' ? 2 : 1,
  envoyee,
  envoyer = envoyerTrace,
  horloge = () => performance.now(),
}: SuiviLecture): () => void {
  const blocs = Array.from(corps.querySelectorAll(`:scope > [${ATTRIBUT_BLOC}]`));
  const mesure = creerMesureCarte({
    kind,
    forme,
    unitKey,
    visite: crypto.randomUUID(),
    blocsTotal: blocs.length,
    envoyee,
    cle: () => crypto.randomUUID(),
    heure: () => new Date().toISOString(),
  });
  const recevoir = (e: EvenementCarte) => {
    for (const trace of mesure.recevoir(e)) envoyer(trace);
  };
  const geste = () => recevoir({ type: 'geste', t: horloge() });
  const visibilite = () =>
    recevoir({ type: document.visibilityState === 'visible' ? 'visible' : 'cachee', t: horloge() });
  const quittee = () => recevoir({ type: 'quittee', t: horloge() });
  // Shown, or back from the page cache (`pageshow`): a new slice, the same visit. A page shown hidden waits.
  const montree = () => {
    if (document.visibilityState === 'visible') recevoir({ type: 'visible', t: horloge() });
  };

  const options = { capture: true, passive: true };
  for (const g of GESTES) window.addEventListener(g, geste, options);
  document.addEventListener('visibilitychange', visibilite);
  window.addEventListener('pagehide', quittee);
  window.addEventListener('pageshow', montree);
  const tic = window.setInterval(() => recevoir({ type: 'tic', t: horloge() }), TIC_MS);
  // A browser without the observer still measures the time ; the blocks then stay at 0. A block already seen is told
  // again only once it has left: a tall one crosses several shares on its way out, and that is no return.
  const enVue = new Set<Element>();
  const observateur =
    typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(
          (entrees) => {
            const rangs: number[] = [];
            for (const e of entrees) {
              if (!vu(e)) enVue.delete(e.target);
              else if (!enVue.has(e.target)) {
                enVue.add(e.target);
                rangs.push(Number(e.target.getAttribute(ATTRIBUT_BLOC)));
              }
            }
            recevoir({ type: 'blocs', t: horloge(), rangs });
          },
          { threshold: SEUILS },
        )
      : null;
  for (const b of blocs) observateur?.observe(b);
  // A reading opened, or shown by his answer, grows its block without always changing its share: asked again.
  const tailles =
    typeof ResizeObserver === 'function'
      ? new ResizeObserver((entrees) => {
          for (const { target } of entrees) {
            observateur?.unobserve(target);
            observateur?.observe(target);
          }
        })
      : null;
  for (const b of blocs) if (b.classList.contains('fx-carte-lecture')) tailles?.observe(b);
  montree();

  return () => {
    for (const g of GESTES) window.removeEventListener(g, geste, options);
    document.removeEventListener('visibilitychange', visibilite);
    window.removeEventListener('pagehide', quittee);
    window.removeEventListener('pageshow', montree);
    window.clearInterval(tic);
    observateur?.disconnect();
    tailles?.disconnect();
    // Leaving the card inside the app (a link of the app, no `pagehide`), or its answers sent: the slice ends here.
    quittee();
  };
}

/** The follow-up of a card, set once its body is in the page ; refused (`suivi` 0): no observer, no listener. */
export function useSuiviLecture(
  corps: RefObject<HTMLElement | null>,
  unitKey: string,
  suivi: Suivi,
): void {
  useEffect(() => {
    const el = corps.current;
    if (!suivi || !el) return undefined;
    return poserSuiviLecture({ corps: el, unitKey, forme: suivi });
  }, [corps, unitKey, suivi]);
}
