import { useEffect, useRef } from 'react';

/**
 * The safety net of a screen that waits for the next one after a stored send: « Commencer » and the notion
 * test (the series stored, its corrections never came). Still there after
 * `ms`, one reload, and the server renders the step reached. Gone already, because the next screen came or because the
 * member left during the send (the answer then lands on an unmounted screen, after its cleanup): nothing, never a reload
 * of the page he went to. Offline at that moment: the reload waits for the network, then happens once if
 * the screen is still there, instead of showing the browser's error page over what he stored.
 * Returns what cancels it: the screen calls it when it leaves.
 */
export function armerFilet(estLa: () => boolean, ms: number): () => void {
  const recharger = () => {
    if (estLa()) window.location.reload();
  };
  let enAttente = false;
  const minuteur = setTimeout(() => {
    if (!estLa()) return;
    if (navigator.onLine) {
      recharger();
      return;
    }
    enAttente = true;
    window.addEventListener('online', recharger, { once: true });
  }, ms);
  return () => {
    clearTimeout(minuteur);
    if (enAttente) window.removeEventListener('online', recharger);
  };
}

/** The wait of « Commencer » (ATTENTE_ECRAN_MS, entree-commencer.tsx), written here as fin-du-module.tsx writes it. */
export const ATTENTE_CONTINUER_MS = 8_000;

/**
 * The crisis help (`aide-de-crise.tsx`, `.fx-aide`) is on the page, held by the state of this page only ; the one the
 * server read on a stored text (`data-rangee`) comes back with a reload.
 */
export const aideALEcran = () => document.querySelector('.fx-aide:not([data-rangee])') !== null;

/**
 * The safety net of a « Continuer » that releases its held screen and reads the page again: the question « après »,
 * the self-assessment, the gate of the video step, his return. The same path as
 * « Commencer »: the answer stored, the update the action carries may never land, and the refresh then waits behind
 * it ; released, the screen stays where it is, its « Continuer » dead. The screen gives the button pressed: still in
 * the page after the wait, the gesture did nothing, one reload, and the server renders the step reached. The predicate
 * is that button, never « still mounted » (the gate stays mounted from one video to the next) ; gone, because the next
 * screen came or the member left, nothing. Never while the crisis help is on the page, at the press or at the end of
 * the wait: it lives in the state of the page only, a reload would take it away. One net per screen: another button
 * pressed replaces it ; the same button pressed again keeps the first deadline, or a member who taps a dead « Continuer »
 * every few seconds would push the reload back for ever ; the screen leaving cancels it.
 */
export function useFiletDuContinuer(): (bouton: Element) => void {
  const filet = useRef<{ bouton: Element; annuler: () => void } | undefined>(undefined);
  useEffect(() => () => filet.current?.annuler(), []);
  return (bouton) => {
    if (filet.current?.bouton === bouton) return;
    filet.current?.annuler();
    const annuler = armerFilet(() => bouton.isConnected && !aideALEcran(), ATTENTE_CONTINUER_MS);
    filet.current = { bouton, annuler };
  };
}
