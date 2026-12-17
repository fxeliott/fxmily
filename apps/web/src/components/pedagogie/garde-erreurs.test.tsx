// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { Component, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import PedagogieLayout from '@/app/(pedagogie)/layout';
import { GardeErreurs, nouveauChargementDePage } from '@/components/pedagogie/garde-erreurs';
import { ADRESSE_ERREUR } from '@/lib/pedagogie/erreurs-appareil';

/**
 * The guard of the browser errors of the formation. Played under a boundary standing
 * for the app's error page (app/error.tsx, as Next mounts it above the formation's layout): a render error reaches
 * that page unchanged, and ONE empty request leaves per page load, whatever the number of errors; Next's own throws
 * (a 404, a redirect) send nothing. The witness of the conception: the guard taken out of the layout, nothing
 * is sent and the last test turns red.
 */
const PAGE_DE_L_APP = 'Page d erreur de l app';
const attrape = vi.fn<(erreur: unknown) => void>();

class FrontiereDeLApp extends Component<{ children: ReactNode }, { tombee: boolean }> {
  override state = { tombee: false };

  static getDerivedStateFromError() {
    return { tombee: true };
  }

  override componentDidCatch(erreur: unknown) {
    attrape(erreur);
  }

  override render() {
    return this.state.tombee ? <p>{PAGE_DE_L_APP}</p> : this.props.children;
  }
}

function Casse({ erreur }: { erreur: unknown }): ReactNode {
  throw erreur;
}

const fetchMock = vi.fn((_adresse: string, _init?: RequestInit) => Promise.resolve({ ok: true }));
/** The one request the guard may send: an empty POST, its address the route's. */
const SIGNAL = [
  ADRESSE_ERREUR,
  { method: 'POST', keepalive: true, credentials: 'same-origin' },
] as const;

const erreurDeFenetre = (erreur: unknown) =>
  window.dispatchEvent(
    new ErrorEvent('error', { error: erreur, message: 'fictive', cancelable: true }),
  );
const rejetDeFenetre = (raison: unknown) =>
  window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason: raison }));

beforeEach(() => {
  nouveauChargementDePage();
  fetchMock.mockClear();
  attrape.mockClear();
  vi.stubGlobal('fetch', fetchMock);
  // React writes every caught error to the console: silenced, the assertions read the boundary and the request.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('le garde des erreurs de la formation', () => {
  it('sans erreur, il rend ses enfants tels quels, sans element ni texte a lui, et n envoie rien', () => {
    const { container } = render(
      <GardeErreurs>
        <p>Une page fictive.</p>
      </GardeErreurs>,
    );
    expect(container.innerHTML).toBe('<p>Une page fictive.</p>');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('une erreur de rendu : un seul signal vide, et la meme erreur remise a la page d erreur de l app', () => {
    const boum = new Error(`message fictif`);
    render(
      <FrontiereDeLApp>
        <GardeErreurs>
          <Casse erreur={boum} />
        </GardeErreurs>
      </FrontiereDeLApp>,
    );
    expect(screen.getByText(PAGE_DE_L_APP)).toBeTruthy();
    expect(attrape).toHaveBeenCalledTimes(1);
    expect(attrape.mock.calls[0]?.[0]).toBe(boum);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(...SIGNAL);
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('message fictif');
  });

  it('une erreur ou un rejet de la fenetre : un seul signal par chargement de page', () => {
    render(
      <GardeErreurs>
        <p>Une page fictive.</p>
      </GardeErreurs>,
    );
    erreurDeFenetre(new Error('premiere'));
    rejetDeFenetre(new Error('rejet'));
    erreurDeFenetre(null);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(...SIGNAL);
    // A new page load: a rejection alone sends the one signal of that load.
    nouveauChargementDePage();
    rejetDeFenetre('raison fictive');
    rejetDeFenetre('raison fictive');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('une erreur de fenetre sans son erreur (autre origine, extension) : aucun signal ; la vraie suivante envoie le sien', () => {
    render(
      <GardeErreurs>
        <p>Une page fictive.</p>
      </GardeErreurs>,
    );
    const taire = (e: Event) => e.preventDefault();
    window.addEventListener('error', taire);
    try {
      erreurDeFenetre(null);
      erreurDeFenetre(undefined);
      expect(fetchMock).not.toHaveBeenCalled();
      erreurDeFenetre(new Error('la vraie'));
    } finally {
      window.removeEventListener('error', taire);
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(...SIGNAL);
  });

  it('demonte (la formation quittee), il n ecoute plus la fenetre', () => {
    const { unmount } = render(
      <GardeErreurs>
        <p>Une page fictive.</p>
      </GardeErreurs>,
    );
    unmount();
    // The window's own report of an error nobody handles (jsdom's « uncaught », which the test runner counts as a
    // failure of the run): a listener of the test plays the browser and cancels it, the guard's absence is what is read.
    const taire = (e: Event) => e.preventDefault();
    window.addEventListener('error', taire);
    try {
      erreurDeFenetre(new Error('ailleurs dans l app'));
      rejetDeFenetre(new Error('ailleurs dans l app'));
    } finally {
      window.removeEventListener('error', taire);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['un 404 de la formation fermee', 'NEXT_HTTP_ERROR_FALLBACK;404'],
    ['une redirection', 'NEXT_REDIRECT;replace;/ailleurs;307;'],
  ])('%s (Next) passe a la frontiere au-dessus sans aucun signal', (_n, digest) => {
    const flot = Object.assign(new Error(digest), { digest });
    render(
      <FrontiereDeLApp>
        <GardeErreurs>
          <Casse erreur={flot} />
        </GardeErreurs>
      </FrontiereDeLApp>,
    );
    expect(attrape.mock.calls[0]?.[0]).toBe(flot);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('un echec de l envoi ne change rien a la page', async () => {
    fetchMock.mockImplementationOnce(() => Promise.reject(new TypeError('reseau fictif')));
    render(
      <GardeErreurs>
        <p>Une page fictive.</p>
      </GardeErreurs>,
    );
    erreurDeFenetre(new Error('x'));
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Une page fictive.')).toBeTruthy();
  });

  it('la mise en page de la formation porte le garde : une page qui casse envoie son signal', () => {
    const boum = new Error('page fictive cassee');
    render(
      <FrontiereDeLApp>
        <PedagogieLayout>
          <Casse erreur={boum} />
        </PedagogieLayout>
      </FrontiereDeLApp>,
    );
    expect(attrape.mock.calls[0]?.[0]).toBe(boum);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(...SIGNAL);
  });
});
