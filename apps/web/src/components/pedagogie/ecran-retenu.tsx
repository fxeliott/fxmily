'use client';

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { useTenirGabarit } from './affiche-video';
import { focusPerdu } from './titre-qui-prend-le-focus';

/** What a screen inside `EcranRetenu` calls: before its write (`retenir`), and when the member moves on (`relacher`). */
export type Retenue = { readonly retenir: () => void; readonly relacher: () => void };

const RetenueContexte = createContext<Retenue | null>(null);

/**
 * Every action of the formation revalidates `/formation` and its layout, and in Next the
 * new tree of the page comes back in the same response as the result: a step screen whose write succeeds is no longer
 * rendered by the server (the step is done, or the answer stored), so it would be unmounted, its outcome, its crisis
 * help and its focus with it, at the instant they show. This boundary is always rendered at the screen's place. Once
 * the screen called `retenir` (before its write, so before the new tree can arrive), it keeps the last screen the server
 * sent, mounted with its state, until the screen calls `relacher` (« Continuer ») or the member leaves the page. Never
 * held, it shows exactly what the server sends ; released with nothing sent, it shows `repli` (the stored sentence of
 * the mirror), or nothing.
 */
export function EcranRetenu({
  children = null,
  repli = null,
  gabarit = false,
}: {
  children?: ReactNode;
  repli?: ReactNode;
  /**
   * A screen that waits for its « Continuer » (the gate, the
   * self-assessment, the free question, his return): held, it keeps the module's template as it was (`ModuleAuGabarit`).
   */
  gabarit?: boolean;
}) {
  const [retenu, setRetenu] = useState(false);
  useTenirGabarit(gabarit && retenu);
  const [dernier, setDernier] = useState<ReactNode>(children);
  const present = children !== null && children !== undefined && children !== false;
  // The last screen sent, kept from the render before (React: « storing information from previous renders »).
  if (present && children !== dernier) setDernier(children);
  const relache = useRef(false);
  const retenue = useMemo<Retenue>(
    () => ({
      retenir: () => setRetenu(true),
      relacher: () => {
        relache.current = true;
        setRetenu(false);
      },
    }),
    [],
  );
  // Released with nothing sent, the screen leaves the document with its « Continuer », which held the
  // focus ; the browser would leave it on the body. It goes to the title of the page (WCAG 2.4.3), unless held elsewhere.
  useEffect(() => {
    if (!relache.current) return;
    relache.current = false;
    if (focusPerdu()) document.querySelector<HTMLElement>('h1[tabindex="-1"]')?.focus();
  }, [retenu]);
  const ecran = present ? children : retenu ? dernier : repli;
  return <RetenueContexte.Provider value={retenue}>{ecran}</RetenueContexte.Provider>;
}

/** The boundary around this screen, or null when it is rendered alone (a test, the atelier). */
export function useRetenue(): Retenue | null {
  return useContext(RetenueContexte);
}

/**
 * The write of a screen inside the boundary. Held before it (its new tree can come back with it) ;
 * refused or lost, released again, so the boundary shows what the server sends, never an old screen it no longer serves.
 */
export async function ecrireRetenu<T>(
  retenue: Retenue | null,
  ecrire: () => Promise<T>,
): Promise<T> {
  retenue?.retenir();
  try {
    return await ecrire();
  } catch (err) {
    retenue?.relacher();
    throw err;
  }
}
