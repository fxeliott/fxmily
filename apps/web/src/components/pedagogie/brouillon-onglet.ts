'use client';

import {
  createContext,
  createElement,
  type ReactNode,
  useContext,
  useEffect,
  useSyncExternalStore,
} from 'react';

import { AideGardee } from './aide-de-crise';
import { reprendreGestes } from './scene/garder';

/**
 * The drafts of this tab (`sessionStorage`): what a member wrote or chose survives a reload and leaves with the tab, so
 * nothing stays on a shared device. Without storage (a private window, blocked site data) the draft lives in the page.
 *
 * A tab outlives a session: the next member of a shared device read the text of the one before in his own field, and
 * could send it under his name. So every key carries the member, by an opaque name each page gives
 * (`<BrouillonsDuMembre nom={nomDesBrouillons(userId)}>`) ; without that name (null), nothing is read nor kept.
 */
const NomDuMembre = createContext<string | null>(null);

/** Named by the page, never by the layout: a layout is not read again on a client navigation, the member may change. */
export function BrouillonsDuMembre({ nom, children }: { nom: string; children: ReactNode }) {
  const aide = useSyncExternalStore(
    sansAbonnement,
    () => aideAuChargement(nom),
    () => false,
  );
  // What he did in a card and that never left this browser leaves now, whichever page he opens.
  useEffect(() => reprendreGestes(nom), [nom]);
  // Once he leaves this screen by a link, the help does not follow him to the next one.
  useEffect(
    () => () => {
      auChargement = false;
    },
    [],
  );
  return createElement(
    NomDuMembre,
    { value: nom },
    aide ? createElement(AideGardee) : null,
    children,
  );
}

/**
 * The crisis help lives in the state of a screen, and two reloads took it away: the one the app offers after a refused
 * send (his text came back from the tab, the numbers did not), and the one Next makes by itself when the answer to a
 * send comes from a newer build. So the tab keeps when and on which page it was shown, never why nor his words, and that
 * same page, loaded within ten minutes, shows it again ; never the next one, each card being a whole load of its own.
 * Read once per document: showing it now is the screen's own work.
 */
const AIDE_GARDEE_MS = 10 * 60_000;
const cleAide = (nom: string) => `fx-aide-gardee:${nom}`;
let auChargement: boolean | undefined;
function aideAuChargement(nom: string): boolean {
  if (auChargement === undefined) {
    const [instant, page] = (lireBrouillon(nom ? cleAide(nom) : null) ?? '').split(' ');
    auChargement =
      page === window.location.pathname && Date.now() - Number(instant) < AIDE_GARDEE_MS;
  }
  return auChargement;
}

/** Whether the help kept through a reload stands on this page: a room, which takes the screen, never opens over it. */
export function useAideGardee(): boolean {
  const nom = useContext(NomDuMembre);
  return useSyncExternalStore(
    sansAbonnement,
    () => nom !== null && aideAuChargement(nom),
    () => false,
  );
}

/** Called by a screen the moment it shows the crisis help. */
export function useGarderAide(): () => void {
  const nom = useContext(NomDuMembre);
  return () =>
    garderBrouillon(nom ? cleAide(nom) : null, `${Date.now()} ${window.location.pathname}`);
}

/** The key of one of his drafts, `<famille>:<his opaque name>:<quoi>`, or null: no member named, no draft. */
export function useCleBrouillon(famille: string, quoi: string): string | null {
  const nom = useContext(NomDuMembre);
  return nom ? `${famille}:${nom}:${quoi}` : null;
}

/** No subscription: a draft belongs to this tab and its screen only ; React reads it again on each render. */
export const sansAbonnement = () => () => {};

export function lireBrouillon(cle: string | null): string | null {
  try {
    return cle === null ? null : window.sessionStorage.getItem(cle);
  } catch {
    return null;
  }
}

/** Keeps the draft ; an empty one is removed, and what is kept beside it (below) leaves with it. */
export function garderBrouillon(cle: string | null, valeur: string): void {
  if (cle === null) return;
  try {
    if (valeur) window.sessionStorage.setItem(cle, valeur);
    else {
      window.sessionStorage.removeItem(cle);
      window.sessionStorage.removeItem(cleAideDuBrouillon(cle));
      oublierLAttente(cle);
    }
  } catch {
    // Nothing to do: it stays on screen.
  }
}

/**
 * A refused send keeps his draft, and the draft has no end: his words of distress came back in the field by a link of
 * the same document, or after the ten minutes above, without a number. So the draft carries that its send showed the
 * help: the screen that gives him his words back shows the numbers with them, for as long as they are there.
 */
const cleAideDuBrouillon = (cle: string) => `${cle}:aide`;
export function garderAideDuBrouillon(cle: string | null): void {
  if (lireBrouillon(cle)) garderBrouillon(cle && cleAideDuBrouillon(cle), 'montree');
}
export const aideDuBrouillon = (cle: string | null): boolean =>
  cle !== null && lireBrouillon(cle) !== null && lireBrouillon(cleAideDuBrouillon(cle)) !== null;

/**
 * The sentence he may add to a card was sent, and did not arrive. A text never waits in the queue of the gestures, which
 * outlives the tab (`scene/garder.ts`, CONTRAT-DONNEES.md point 5): it stays his draft, here, and leaves by its field alone.
 * Beside it, the address of its card, never a word of it: the end of a card and the home then lead him back to it, until it is
 * stored or he empties the field.
 */
const ATTENTE = ':attente';
const RE_CARTE = /^\/formation\/[a-z0-9-]+\/[a-z0-9-]+$/;
const lecteurs = new Set<() => void>();
const suivreLesAttentes = (f: () => void) => {
  lecteurs.add(f);
  return () => void lecteurs.delete(f);
};
export function mettreEnAttente(cle: string | null): void {
  if (cle === null || !lireBrouillon(cle)) return;
  garderBrouillon(cle + ATTENTE, window.location.pathname);
  lecteurs.forEach((f) => f());
}
export function oublierLAttente(cle: string | null): void {
  if (cle === null || lireBrouillon(cle + ATTENTE) === null) return;
  window.sessionStorage.removeItem(cle + ATTENTE);
  lecteurs.forEach((f) => f());
}
/** The address of the first card whose sentence waits in this tab, read again and never trusted ; none, null. */
function carteEnAttente(nom: string | null): string | null {
  if (nom === null) return null;
  try {
    const { sessionStorage: garde } = window;
    for (let i = 0; i < garde.length; i++) {
      const cle = garde.key(i) ?? '';
      if (!cle.startsWith(`fx-carte-brouillon:${nom}:`) || !cle.endsWith(ATTENTE)) continue;
      const adresse = garde.getItem(cle) ?? '';
      if (RE_CARTE.test(adresse)) return adresse;
    }
  } catch {
    // Nothing is kept: nothing waits.
  }
  return null;
}
/** Where a sentence of his waits, and whether it is this very page. */
export function usePhraseEnAttente(): { readonly adresse: string; readonly ici: boolean } | null {
  const nom = useContext(NomDuMembre);
  const adresse = useSyncExternalStore(
    suivreLesAttentes,
    () => carteEnAttente(nom),
    () => null,
  );
  return adresse === null ? null : { adresse, ici: adresse === window.location.pathname };
}
