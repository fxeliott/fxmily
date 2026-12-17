import {
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { COPY } from '@/lib/pedagogie/copy';
import type { GesteExercice } from '@/lib/pedagogie/evenements';

import { Enligne, type Revoir } from '../bloc-texte';

const MOUVEMENT_REDUIT = '(prefers-reduced-motion: reduce)';
function abonnerMouvement(rappel: () => void) {
  if (typeof window.matchMedia !== 'function') return () => {};
  const requete = window.matchMedia(MOUVEMENT_REDUIT);
  requete.addEventListener('change', rappel);
  return () => requete.removeEventListener('change', rappel);
}
const mouvementPermis = () =>
  typeof IntersectionObserver !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  !window.matchMedia(MOUVEMENT_REDUIT).matches;

/**
 * May a schema play its drawing ? An observer exists and reduced motion is off. Read during the render
 * (the server and the hydration say no: the still, final state), never set in an effect ; it follows a change of the
 * reduced-motion setting while the card is open.
 */
export function useMouvementPermis(): boolean {
  return useSyncExternalStore(abonnerMouvement, mouvementPermis, () => false);
}

/**
 * The one rule of every drawing that moves. At rest a schema shows its FINAL
 * drawing: on the server, under reduced motion, without an observer, and while it has never entered the screen (a
 * full-page capture, a screen reader, a jump to it). Seven schemas held a hidden first frame from their mount until
 * an observer saw them, so a capture or a reader that never scrolled got an empty drawing. The motion now starts
 * only when the drawing, first seen below the screen, enters it from below with its top edge in the last quarter of
 * the SCREEN (`ENTREE_MAX`): its hidden first frame is then a sliver at the bottom, never painted over a drawing
 * already in view. Seen at once, entered from the top or reached by a jump, it stays whole and still ; "Rejouer" (or
 * a touch) plays it. (the share of the DRAWING was judged before, so a wheel notch of 100 px showed
 * more than a quarter of a short drawing and 3 drawings out of 7 never moved at 1440 ; the share of the screen does
 * not depend on the drawing's height.)
 */
const ENTREE_MAX = 0.25;

/** Calls `jouer` once, at the entry from below that the rule above allows ; never while `actif` is false. */
export function useEntreeParLeBas(
  ref: RefObject<Element | null>,
  jouer: () => void,
  actif: boolean,
): void {
  useEffect(() => {
    const el = ref.current;
    if (!actif || !el || typeof IntersectionObserver === 'undefined') return;
    let enDessous = false;
    const io = new IntersectionObserver(
      (entrees) => {
        const e = entrees[entrees.length - 1];
        if (!e) return;
        const haut = e.rootBounds?.top ?? 0;
        const hauteur = e.rootBounds?.height ?? window.innerHeight;
        if (!e.isIntersecting) {
          enDessous = e.boundingClientRect.top >= haut + hauteur - 1;
          return;
        }
        io.disconnect();
        // In view at its first sight, entered from the top, or its top already high on the screen (a jump): it stays
        // final (playing would flash it whole, empty, drawn).
        if (enDessous && e.boundingClientRect.top >= haut + (1 - ENTREE_MAX) * hauteur) jouer();
      },
      { threshold: 0 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, jouer, actif]);
}

/**
 * A drawing whose motion plays once and ends on its own final state (CSS animations filled `both` or `backwards`):
 * `joue` is false at rest (the final drawing), true from its entry ; `rejouer` plays it again, `tour` remounts it.
 */
export function useJoueALEntree<E extends Element>() {
  const ref = useRef<E>(null);
  const permis = useMouvementPermis();
  const [joue, setJoue] = useState(false);
  const [tour, setTour] = useState(0);
  const rejouer = useCallback(() => {
    setJoue(true);
    setTour((t) => t + 1);
  }, []);
  useEntreeParLeBas(ref, rejouer, permis);
  return { ref, joue: permis && joue, tour, rejouer, permis };
}

/*
 * The column is ONE width, 720 px, for the text and every surface (a schema
 * draws for the width of its surface, `@container fx-surface`, never wider than the text) ; the text scale of the
 * schemas has 14 px for its floor (`--fx-sch-petit` 14, `--fx-sch-courant` 15, `--fx-sch-fort` 17, `--fx-sch-grand`
 * 21) ; the dashed line is gone from the language: `eteint` is a plain, quiet pill (flat, no edge, no shadow) ;
 * `RepliSchema` folds an explanation by default, behind the one secondary button. What follows still holds otherwise.
 */

/**
 * What every schema of a card receives, and the common surface every
 * schema applies, so the nine cards read as one language. Why: the first pass gave five forms of schema title, seven
 * text sizes, four secondary buttons, "Rejouer" in two places, two radii, a dashed line with two meanings and flat
 * surfaces.
 *
 * - `SurfaceSchema`: the one surface (radius 20, the light of the language in both themes: lit edge top right, shadow
 *   to the bottom left), the one title form (a title, then an optional instruction), the one place of "Rejouer"
 *   (bottom right, under the drawing). The surface is a size container named `fx-surface`: a schema draws for the
 *   width with `@container fx-surface (min-width: 640px)`, never with the viewport (880 px wide at 1440).
 * - `PlanSchema`: a plane inside a surface, separated by matter and shadow (never a very light grey on white, never a
 *   black hole in the dark). `eteint` is the ONLY meaning of the dashed line: gone, switched off.
 * - `BoutonSecondaire`: the one secondary button (44 px, 15 px semibold, the plane's matter).
 * - The text scale of the schemas is four tokens of formation.css, 13 px the floor: `--fx-sch-petit` 13,
 *   `--fx-sch-courant` 15, `--fx-sch-fort` 17, `--fx-sch-grand` 21.
 *
 * `lignes` are the lines of the block (its text split by line, empty lines removed) ; `attributs` its `cle=valeur` ;
 * `carte` the number of the card ; `videoId` the card's video, for the time chips of its lines.
 */
export interface SchemaProps {
  id: string;
  lignes: readonly string[];
  texte: string;
  attributs: Readonly<Record<string, string>>;
  carte: number;
  videoId: string | null;
  onRevoir?: Revoir | undefined;
  /**
   * Nothing a member does is lost: an exercise hands each gesture here (what he set, what he
   * predicted, where he filed), and the screen sends it to his journal. Absent, the exercise plays as before.
   */
  onGeste?: ((geste: GesteExercice) => void) | undefined;
}

/** The lines of a block as every schema receives them: split by line, trimmed, empty lines removed. */
export function lignesDuBloc(texte: string): string[] {
  return texte
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

function classes(base: string, plus: string | undefined): string {
  return plus ? `${base} ${plus}` : base;
}

function IconeRejouer() {
  return (
    <svg aria-hidden="true" viewBox="0 0 18 18" width="18" height="18">
      <path
        d="M3.6 9a5.4 5.4 0 1 0 1.6-3.85M3.6 3.4v3.2h3.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The one secondary button of the schemas and of the card screen. */
export function BoutonSecondaire({
  icone,
  children,
  className,
  ...reste
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> & { icone?: ReactNode | undefined }) {
  return (
    <button type="button" className={classes('fx-carte-bouton', className)} {...reste}>
      {icone}
      <span>{children}</span>
    </button>
  );
}

/** A plane inside a surface. `eteint`: gone, switched off, the one meaning of the dashed line. */
export function PlanSchema({
  eteint = false,
  className,
  children,
  ...reste
}: HTMLAttributes<HTMLDivElement> & { eteint?: boolean | undefined }) {
  return (
    <div
      className={classes('fx-carte-plan', className)}
      data-eteint={eteint ? '' : undefined}
      {...reste}
    >
      {children}
    </div>
  );
}

function IconeChevron() {
  return (
    <svg aria-hidden="true" viewBox="0 0 18 18" width="18" height="18">
      <path
        d="m4.5 7 4.5 4.5L13.5 7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * An explanation folded by default (the simulator says less before it is played). A native disclosure, so
 * the keyboard and a screen reader open it with no script ; its button is the one secondary button.
 */
export function RepliSchema({
  ouvrir = COPY['carte.repli.ouvrir'],
  fermer = COPY['carte.repli.fermer'],
  className,
  children,
}: {
  ouvrir?: string | undefined;
  fermer?: string | undefined;
  className?: string | undefined;
  children: ReactNode;
}) {
  const [ouvert, setOuvert] = useState(false);
  // Opened before the page was ready, it told nobody: read once at its mount. `open` is the reader's, so the attribute
  // the server did not write is no mismatch.
  const lire = useCallback((d: HTMLDetailsElement | null) => {
    if (d) setOuvert(d.open);
  }, []);
  return (
    <details
      ref={lire}
      suppressHydrationWarning
      className={classes('fx-carte-repli', className)}
      onToggle={(e) => setOuvert(e.currentTarget.open)}
    >
      <summary className="fx-carte-bouton">
        <span>{ouvert ? fermer : ouvrir}</span>
        <IconeChevron />
      </summary>
      <div className="fx-carte-repli-corps">{children}</div>
    </details>
  );
}

/**
 * One gesture per press, for every drawing (the guard was on the
 * simulator alone, and a held Enter on a case of the four cases still filed and took back its trade at each repeat).
 * A held Enter repeats a focused button's click in a real browser, and a held arrow walks a group of radios: each
 * repeat was a gesture, a row of his journal, and the day's cap of the card, which its exercises share. The arrows of
 * a text field are left alone (they move its caret), and so is a held Space (it clicks once, on release).
 */
function unePressionParGeste(e: KeyboardEvent<HTMLElement>) {
  if (!e.repeat) return;
  const radio = e.target instanceof HTMLInputElement && e.target.type === 'radio';
  if (e.key === 'Enter' || (radio && e.key.startsWith('Arrow'))) e.preventDefault();
}

/** The one surface of a schema: its title, its drawing, and "Rejouer" always in the same place. */
export function SurfaceSchema({
  id,
  titre,
  consigne,
  onRejouer,
  className,
  children,
  onKeyDown,
  ...reste
}: Omit<HTMLAttributes<HTMLElement>, 'title'> & {
  id: string;
  titre?: ReactNode | undefined;
  consigne?: ReactNode | undefined;
  onRejouer?: (() => void) | undefined;
}) {
  return (
    <figure
      className={classes('fx-carte-schema', className)}
      data-schema={id}
      {...reste}
      onKeyDown={(e) => {
        unePressionParGeste(e);
        onKeyDown?.(e);
      }}
    >
      {titre || consigne ? (
        <figcaption className="fx-carte-schema-tete">
          {titre ? <span className="fx-carte-schema-titre">{titre}</span> : null}
          {consigne ? <span className="fx-carte-schema-consigne">{consigne}</span> : null}
        </figcaption>
      ) : null}
      {children}
      {onRejouer ? (
        <div className="fx-carte-schema-pied" data-rejouer="">
          <BoutonSecondaire icone={<IconeRejouer />} onClick={onRejouer}>
            {COPY['carte.schema.rejouer']}
          </BoutonSecondaire>
        </div>
      ) : null}
    </figure>
  );
}

export function SchemaEnConstruction({ id, lignes, videoId, onRevoir }: SchemaProps) {
  // The drawing of an analogy sits under its own words: repeating them would show the text twice.
  const montrees = id.startsWith('analogie@') ? [] : lignes;
  return (
    <SurfaceSchema id={id} data-stub="">
      {montrees.length > 0 ? (
        <ul className="fx-carte-schema-lignes">
          {montrees.map((ligne, i) => (
            <li key={i}>
              <Enligne texte={ligne} videoId={videoId} onRevoir={onRevoir} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="fx-carte-schema-vide">
          {
            COPY[
              id === 'simulateur-risque'
                ? 'carte.simulateur.en-construction'
                : 'carte.schema.en-construction'
            ]
          }
        </p>
      )}
    </SurfaceSchema>
  );
}
