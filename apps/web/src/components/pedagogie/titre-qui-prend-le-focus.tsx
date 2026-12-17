'use client';

import { useEffect, useRef } from 'react';

/**
 * A heading that takes the focus when it mounts and nobody holds it (WCAG 2.4.3:
 * a button that disappears must not drop the focus on the body). After « Commencer », the
 * button is gone and this heading of the next state takes over. Its own file: the end of a module
 * uses it too, and only the formation home may import the gesture « Commencer » (`ecrivain-entree.test.ts`).
 */
export function TitreQuiPrendLeFocus({
  id,
  className,
  children,
  niveau = 'h1',
}: {
  id: string;
  className: string;
  children: string;
  /** `h2` for a part that arrives under a page title already there (the corrections of the test). */
  niveau?: 'h1' | 'h2';
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusPerdu()) ref.current?.focus();
  }, []);
  const Titre = niveau;
  return (
    <Titre ref={ref} id={id} className={className} tabIndex={-1}>
      {children}
    </Titre>
  );
}

/**
 * Nobody holds the focus: it is nowhere, on the body, or on an element that left the document (a removed button ;
 * A browser moves it to the body, jsdom may keep the detached element).
 */
export function focusPerdu(): boolean {
  const actif = document.activeElement;
  return !actif || actif === document.body || !actif.isConnected;
}
