'use client';

import { Component, type ReactNode } from 'react';

import { ADRESSE_ERREUR } from '@/lib/pedagogie/erreurs-appareil';

/**
 * The guard of the browser errors of the formation, mounted by its layout only. An
 * error of a page (a render that throws, an `error` or an `unhandledrejection` of the window) sends ONE empty request
 * to `/api/formation/erreur`, the first of the page load; the server counts it per day and device class
 * (`lib/pedagogie/erreurs-appareil.ts`). Nothing of the error leaves the browser: no message, no stack, no page.
 *
 * It changes nothing the member sees. It renders no element and no text; a render error it catches is thrown again,
 * the same value, to the app's own error page (app/error.tsx, as before: no error.tsx in the formation),
 * after one empty frame, since React only calls `componentDidCatch` for a boundary that commits. Not
 * counted: Next's own control-flow throws (a 404, a redirect), an `error` event that carries no error (a script of
 * another origin or of an extension), and an error that kills the page before this guard mounts.
 */

/** One signal per page load: a module flag lives as long as the page, across the client navigations. */
let signale = false;

/** For the tests: a new page load. */
export function nouveauChargementDePage(): void {
  signale = false;
}

/** Next's own throws (`notFound`, `redirect`, a bailout to the client): the router's flow, no error of the page. */
function estDeNext(erreur: unknown): boolean {
  const digest =
    typeof erreur === 'object' && erreur !== null
      ? (erreur as { digest?: unknown }).digest
      : undefined;
  return (
    typeof digest === 'string' &&
    (digest.startsWith('NEXT_') ||
      digest === 'BAILOUT_TO_CLIENT_SIDE_RENDERING' ||
      digest === 'DYNAMIC_SERVER_USAGE')
  );
}

/** The one signal of the page load: an empty POST that outlives the page, its answer and its failure ignored. */
export function signalerErreur(erreur: unknown): void {
  if (signale || estDeNext(erreur)) return;
  signale = true;
  try {
    void fetch(ADRESSE_ERREUR, {
      method: 'POST',
      keepalive: true,
      credentials: 'same-origin',
    }).catch(() => undefined);
  } catch {
    // No fetch in this browser: nothing is sent, nothing else changes.
  }
}

type Etat = { readonly prise: { readonly valeur: unknown } | null; readonly relancer: boolean };

export class GardeErreurs extends Component<{ children: ReactNode }, Etat> {
  override state: Etat = { prise: null, relancer: false };

  static getDerivedStateFromError(valeur: unknown): Partial<Etat> {
    return { prise: { valeur } };
  }

  override componentDidMount(): void {
    window.addEventListener('error', this.surErreur);
    window.addEventListener('unhandledrejection', this.surRejet);
  }

  override componentWillUnmount(): void {
    window.removeEventListener('error', this.surErreur);
    window.removeEventListener('unhandledrejection', this.surRejet);
  }

  override componentDidCatch(valeur: unknown): void {
    signalerErreur(valeur);
    this.setState({ relancer: true });
  }

  // An `error` event without its error is a script the page cannot read (another origin, a browser extension: « Script
  // error. »), never the formation's own: not counted.
  private readonly surErreur = (e: ErrorEvent): void => {
    if (e.error != null) signalerErreur(e.error);
  };
  private readonly surRejet = (e: Event): void =>
    signalerErreur((e as PromiseRejectionEvent).reason);

  override render(): ReactNode {
    const { prise, relancer } = this.state;
    // The same value, to the boundary above: the page the member sees is the app's, as without this guard.
    if (prise && relancer) throw prise.valeur;
    return prise ? null : this.props.children;
  }
}
