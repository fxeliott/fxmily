'use client';

import { useEffect, useRef, useState } from 'react';

/** The files of the build lost in this tab, by address: a count per file, never a window. */
const CLE_REPRISE = 'fx-reprise-morceau';
/** A tab that has lost this many distinct files is broken, not unlucky: no more reloads, the error page. */
const PERTES_MAX = 20;

/**
 * The gestures of the formation that wait for their next screen. Only a file lost while one
 * waits is a file the screen awaits: a file lost while none waits (a prefetch of a link of the shell, a navigation
 * that leaves the formation) reloads nothing. If the screen needs it later, the safety net of the gesture reloads
 * (`EntreeCommencer`).
 */
let attentes = 0;

/** A gesture of the formation starts waiting for its next screen ; the function returned ends that wait, once. */
export function attendreLEcran(): () => void {
  attentes += 1;
  let finie = false;
  return () => {
    if (finie) return;
    finie = true;
    attentes -= 1;
  };
}

/**
 * The address of a file of the build in a text, from its `static/` part, without the final dot of a sentence nor a closing
 * bracket (webpack writes « (error: …/x.js) ») ; a bracket inside a name stays (webpack's route groups, app/(pedagogie)/…).
 * Also read by « Un passé, vingt avenirs », whose « Recommencer » asks this address again before reloading
 * (a kept bracket made an address that answers 404 ; brackets left out everywhere cut a group).
 */
export function adresseDuFichier(texte: string): string | null {
  return /static\/[^\s'"?#]*[^\s'"?#.()]/.exec(texte)?.[0] ?? null;
}

/**
 * The file of the build that did not load, by its address: its <script>, or the address the loader of code names in
 * its error (Turbopack, or the words of WebKit) ; a `ChunkLoadError` that names none counts as one file. Null when
 * the event is not a lost file of the build.
 */
function fichierPerdu(e: Event): string | null {
  if (e.target instanceof HTMLScriptElement)
    return e.target.src.includes('/_next/static/') ? adresseDuFichier(e.target.src) : null;
  const raison: unknown = e instanceof ErrorEvent ? e.error : (e as PromiseRejectionEvent).reason;
  if (!(raison instanceof Error)) return null;
  if (raison.message.includes('static/chunks/')) return adresseDuFichier(raison.message);
  return raison.name === 'ChunkLoadError' ? raison.name : null;
}

/**
 * A reload may answer this lost file: never lost before in this tab, and now written down. The same file lost
 * again after its reload, too many files lost, or storage refused (no guard against a loop): no reload.
 */
function rechargementPermis(fichier: string): boolean {
  try {
    const lus: unknown = JSON.parse(window.sessionStorage.getItem(CLE_REPRISE) ?? '[]');
    const pertes = Array.isArray(lus) ? lus.filter((x): x is string => typeof x === 'string') : [];
    if (pertes.includes(fichier) || pertes.length >= PERTES_MAX) return false;
    window.sessionStorage.setItem(CLE_REPRISE, JSON.stringify([...pertes, fichier]));
    return true;
  } catch {
    return false;
  }
}

/**
 * A file of the build lost on its way (a phone's network, a release that removed old
 * files) left the member on « Un instant » without end: nothing in the app recovered. Mounted once by the
 * formation's layout, this reloads the page when a file the screen awaits is lost (the server then renders the step
 * the member reached) ; the same file lost again in this tab, it throws, and the boundary above shows the app's own
 * error page (app/error.tsx). No state, no text and no box of its own: nothing of the formation shows before its 404.
 *
 * Limit, written and not covered: the listener is born with the hydration, so a file lost
 * before it is seen by nobody. What the member then sees depends on the file lost: measured (Chromium and
 * WebKit), the app's error page (app/error.tsx, « Quelque chose a cassé ») with its retry ; not measured, a file
 * without which the page never hydrates would leave « Commencer » shown and doing nothing.
 */
export function RepriseMorceau() {
  const [perdu, setPerdu] = useState<Error | null>(null);
  const traite = useRef(false);
  useEffect(() => {
    const surPerte = (e: Event) => {
      // One answer per page (a lost file is often seen twice: its <script>, then the loader's rejection), and only
      // while a gesture waits for its screen.
      if (traite.current || attentes === 0) return;
      const fichier = fichierPerdu(e);
      if (!fichier) return;
      traite.current = true;
      if (rechargementPermis(fichier)) window.location.reload();
      else setPerdu(new Error('A file of the build was lost again after its reload'));
    };
    // Capture: a <script> that fails to load fires an error event that does not bubble.
    window.addEventListener('error', surPerte, true);
    window.addEventListener('unhandledrejection', surPerte);
    return () => {
      window.removeEventListener('error', surPerte, true);
      window.removeEventListener('unhandledrejection', surPerte);
    };
  }, []);
  if (perdu) throw perdu;
  return null;
}
