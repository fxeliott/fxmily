'use client';

import Link from 'next/link';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';

import {
  monterLeLieu,
  type Lieu,
  type VueDeLigne,
} from '@/components/pedagogie/scene/lieu-de-la-ligne';
import { COPY } from '@/lib/pedagogie/copy';
import { arretDuMembre, type Arret } from '@/lib/pedagogie/ligne-du-parcours';

/**
 * The first screen of the formation as one line of light (scene/lieu-de-la-ligne.ts): the page writes its views, its words
 * and its forms on the server, whole ; this component gives them the living image behind, and the finger that slides along
 * it. Nothing here decides what is open, and nothing is lost without it: a view opens by its address (`#ton-parcours`, the
 * sheet of the style does it alone with `:target`), a sheet by its popover, a module by its `details`. So the page works before it is alive,
 * with no script at all, and the Back button closes what a touch opened.
 */
const AUCUN: readonly Arret[] = [];

type Ligne = {
  readonly arrets: readonly Arret[];
  readonly sien: number;
  readonly choisi: number;
  readonly choisir: (i: number) => void;
  readonly proche: (clientX: number) => number | null;
  /** The question of the point that came back is answered, or not any more. */
  readonly rendre: (oui: boolean) => void;
};
const Contexte = createContext<Ligne | null>(null);
function useLigne(): Ligne {
  const ligne = useContext(Contexte);
  if (!ligne) throw new Error('un point de la ligne vit dans LigneEnScene');
  return ligne;
}

/** The question of his return is answered on this very page: its point goes out before the server is read again. */
export function useRevisionRendue(rendue: boolean): void {
  const rendre = useContext(Contexte)?.rendre;
  useEffect(() => {
    if (!rendue || !rendre) return undefined;
    rendre(true);
    return () => rendre(false);
  }, [rendue, rendre]);
}

const calme = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clair = () => document.documentElement.classList.contains('light');

const suivreLAdresse = (dire: () => void) => {
  window.addEventListener('hashchange', dire);
  return () => window.removeEventListener('hashchange', dire);
};

/**
 * The names laid on the image: said by the page beside it, so hidden from a screen reader. Only over a line with stops: the
 * screen of the agreement has none, for every word it shows is under the version he accepts (mots-du-suivi.ts).
 */
function Noms({ arrets, choisi }: { arrets: readonly Arret[]; choisi: number }) {
  return (
    <div className="fx-ligne-noms" aria-hidden="true">
      <span className="fx-ligne-nom" data-ligne-mot="chip">
        {arrets[choisi]?.nom}
      </span>
      <span className="fx-ligne-nom" data-ligne-mot="due">
        {COPY['revoir.titre']}
      </span>
      {arrets.map((a, i) =>
        a.petit ? null : (
          <span key={a.cle} className="fx-ligne-nom" data-ligne-arret={i}>
            {a.nom}
          </span>
        ),
      )}
    </div>
  );
}

export function LigneEnScene({
  vue,
  vues = {},
  arrets = AUCUN,
  due: dueServie = null,
  lent = false,
  children,
}: {
  /** The view the page opens on. */
  vue: VueDeLigne;
  /** The views its links open, by their address: `{ 'ton-parcours': 'parcours' }`. */
  vues?: Readonly<Record<string, VueDeLigne>>;
  arrets?: readonly Arret[];
  /** The stop that comes back to him today ; null: none. */
  due?: number | null;
  /** He comes back after an absence: the light takes its time, the words wait for it. */
  lent?: boolean;
  children: ReactNode;
}) {
  const racine = useRef<HTMLDivElement>(null);
  const lieu = useRef<Lieu | null>(null);
  const cible = useSyncExternalStore(
    suivreLAdresse,
    () => window.location.hash.slice(1),
    () => null,
  );
  /** The view open by its address, '' for the first ; null before the page is alive: the sheet then reads the address. */
  const ouverte = cible === null ? null : vues[cible] ? cible : '';
  const vueLa = vues[ouverte ?? ''] ?? vue;
  const sien = arretDuMembre(arrets);
  const [rendue, rendre] = useState(false);
  const due = rendue ? null : dueServie;
  const cle = `${due}|${arrets.map((a) => `${a.cle}:${a.etat}`).join('|')}`;
  // What he holds is forgotten as soon as the server says other stops: a done step is never still named as closed.
  const [choix, setChoix] = useState<{ pour: string; i: number } | null>(null);
  const choisi = choix?.pour === cle ? choix.i : sien;

  const depart = useRef({ vue: vueLa, arrets, due, lent });
  const dite = useRef(cle);
  useEffect(() => {
    const boite = racine.current;
    if (!boite) return undefined;
    const monte = monterLeLieu(boite, {
      ...depart.current,
      vue: vues[window.location.hash.slice(1)] ?? depart.current.vue,
      calme,
      clair,
    });
    lieu.current = monte;
    // A module unfolds in the path: its line follows the names while the sheet moves them.
    const deplie = () => monte?.suis(calme() ? 1 : 420);
    boite.addEventListener('toggle', deplie, true);
    return () => {
      boite.removeEventListener('toggle', deplie, true);
      monte?.detruis();
      lieu.current = null;
    };
    // The place is built once: what changes after is told to it below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const premiere = useRef(true);
  useEffect(() => {
    lieu.current?.vue(vueLa);
    if (premiere.current) {
      premiere.current = false;
      return;
    }
    // A view opens at its top, wherever the last one was read ; the focus goes to it, so a reader hears it. The Back button
    // leaves no target: the title of the page then.
    if ((racine.current?.getBoundingClientRect().top ?? 0) < 0)
      racine.current?.scrollIntoView?.({ block: 'start' });
    const but =
      document.getElementById(window.location.hash.slice(1)) ??
      racine.current?.querySelector<HTMLElement>('h1[tabindex="-1"]');
    if (but && racine.current?.contains(but)) but.focus({ preventScroll: true });
  }, [vueLa]);
  useEffect(() => {
    if (dite.current === cle) return;
    dite.current = cle;
    lieu.current?.pose(arrets, due);
  }, [cle, arrets, due]);

  const choisir = useCallback(
    (i: number) => {
      if (i === choisi || !arrets[i]) return;
      navigator.vibrate?.(8);
      setChoix({ pour: cle, i });
      lieu.current?.choisis(i, true);
    },
    [arrets, choisi, cle],
  );
  const proche = useCallback((clientX: number) => lieu.current?.proche(clientX) ?? null, []);
  const ligne = useMemo(
    () => ({ arrets, sien, choisi, choisir, proche, rendre }),
    [arrets, sien, choisi, choisir, proche],
  );
  return (
    <div
      ref={racine}
      className="fx-ligne"
      data-ouverte={ouverte ?? undefined}
      data-lent={lent ? '' : undefined}
    >
      <canvas className="fx-ligne-toile" data-ligne-toile="" aria-hidden="true" />
      <div className="fx-ligne-voile" aria-hidden="true" />
      {arrets.length > 0 ? <Noms arrets={arrets} choisi={choisi} /> : null}
      <Contexte.Provider value={ligne}>{children}</Contexte.Provider>
    </div>
  );
}

/**
 * His finger along the line: every stop says its name and what opens it. A slider, so the arrows of a keyboard and a screen
 * reader walk it too. A mouse that only passes shows, one that presses keeps: the link of a card done stays reachable.
 */
export function DoigtSurLaLigne() {
  const { arrets, sien, choisi, choisir, proche } = useLigne();
  const tient = useRef(false);
  const garde = useRef(false);
  if (arrets.length < 2) return null;
  const ici = arrets[choisi]!;
  const va = (e: PointerEvent) => {
    const i = proche(e.clientX);
    if (i !== null) choisir(i);
  };
  const touches: Readonly<Record<string, number>> = {
    ArrowRight: choisi + 1,
    ArrowUp: choisi + 1,
    ArrowLeft: choisi - 1,
    ArrowDown: choisi - 1,
    Home: 0,
    End: arrets.length - 1,
  };
  const presse = (e: KeyboardEvent) => {
    const vers = touches[e.key];
    if (vers === undefined) return;
    e.preventDefault();
    garde.current = true;
    choisir(Math.max(0, Math.min(arrets.length - 1, vers)));
  };
  return (
    <div
      className="fx-ligne-doigt"
      role="slider"
      tabIndex={0}
      aria-label={COPY['formation.etapes']}
      aria-valuemin={1}
      aria-valuemax={arrets.length}
      aria-valuenow={choisi + 1}
      aria-valuetext={[ici.nom, ici.titre === ici.nom ? '' : ici.titre, ici.dit]
        .filter(Boolean)
        .join('. ')
        .replace(/\.\./g, '.')}
      onPointerDown={(e) => {
        tient.current = true;
        garde.current = true;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        va(e);
      }}
      onPointerMove={(e) => {
        if (tient.current || (e.pointerType === 'mouse' && !garde.current)) va(e);
      }}
      onPointerUp={() => (tient.current = false)}
      onPointerCancel={() => (tient.current = false)}
      onPointerLeave={() => {
        if (!tient.current && !garde.current) choisir(sien);
      }}
      onKeyDown={presse}
    />
  );
}

/** What the words say of the stop he holds ; on his own, what the page wrote (`children`). */
export function MotsDuPoint({ children }: { children: ReactNode }) {
  const { arrets, sien, choisi } = useLigne();
  const a = arrets[choisi];
  return (
    <div className="fx-ligne-point">
      {!a || choisi === sien ? (
        children
      ) : (
        <div key={a.cle} className="fx-ligne-point-tenu">
          <p className="fx-ligne-dit">
            <strong>
              {a.titre}
              {a.dit ? '.' : ''}
            </strong>{' '}
            {a.dit}
          </p>
          {a.lien ? (
            <Link href={a.lien.href} className="fx-ligne-lien">
              {a.lien.mot}
            </Link>
          ) : null}
        </div>
      )}
    </div>
  );
}
