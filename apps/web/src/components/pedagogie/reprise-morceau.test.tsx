// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { Component, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The app's error page lazy-imports `@sentry/nextjs` in an effect: stubbed, no SDK and no network.
vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }));

import PedagogieLayout from '@/app/(pedagogie)/layout';
import PageErreurDeLApp from '@/app/error';
import { adresseDuFichier, attendreLEcran } from '@/components/pedagogie/reprise-morceau';
import { COPY } from '@/lib/pedagogie/copy';

/**
 * A file of the build lost on its way (a phone's network, a release that removed old
 * files) left the member on « Un instant » without end: nothing in the app recovered. Played through the formation's
 * own layout, under the app's error boundary as Next mounts it (app/error.tsx): a lost file the screen awaits reloads
 * the page once ; the same file lost again in the tab, the app's own error page shows. Never a loop, never « Un
 * instant » without end, and no text of the formation's own. a count per file, not a window of 60 s ;
 * only while a gesture waits for its screen ; the loader's ChunkLoadError alone.
 */
class FrontiereDeLApp extends Component<{ children: ReactNode }, { erreur: Error | null }> {
  override state: { erreur: Error | null } = { erreur: null };

  static getDerivedStateFromError(erreur: Error) {
    return { erreur };
  }

  override render() {
    if (!this.state.erreur) return this.props.children;
    return (
      <PageErreurDeLApp error={this.state.erreur} reset={() => this.setState({ erreur: null })} />
    );
  }
}

const PAGE_ERREUR = 'Quelque chose a cassé';
const reload = vi.fn();
let finAttente: (() => void) | undefined;

beforeEach(() => {
  // The page's own address, with a reload the test counts (jsdom does not navigate).
  vi.stubGlobal('location', Object.assign(new URL(window.location.href), { reload }));
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  finAttente?.();
  finAttente = undefined;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  reload.mockReset();
});

/** The formation at rest: no gesture waits for a screen. */
function formationAuRepos() {
  render(
    <FrontiereDeLApp>
      <PedagogieLayout>
        <button type="button">{COPY['entree.commencer']}</button>
      </PedagogieLayout>
    </FrontiereDeLApp>,
  );
}

/** The formation while « Commencer » waits for the next screen: its button says « Un instant ». */
function formationEnAttente() {
  finAttente?.();
  finAttente = attendreLEcran();
  render(
    <FrontiereDeLApp>
      <PedagogieLayout>
        <button type="button" aria-busy>
          {COPY['entree.envoi']}
        </button>
      </PedagogieLayout>
    </FrontiereDeLApp>,
  );
}

/** The page reloaded: a new formation, the same tab (sessionStorage kept), the gesture waiting again. */
function apresLeRechargement() {
  cleanup();
  formationEnAttente();
}

/** A file of the build that fails to load: the error event of its <script>, which does not bubble. */
function perdreUnFichier(src = '/_next/static/chunks/module-perdu.js') {
  const script = document.createElement('script');
  script.src = src;
  document.head.append(script);
  act(() => {
    script.dispatchEvent(new Event('error'));
  });
  script.remove();
}

/** An error the page did not catch, as the browser reports it on the window. */
function signaler(evenement: Event) {
  act(() => {
    window.dispatchEvent(evenement);
  });
}

describe('un fichier du build perdu : la formation reprend', () => {
  it('un fichier perdu recharge la page une seule fois, sans montrer la page d erreur', () => {
    formationEnAttente();
    perdreUnFichier();
    perdreUnFichier('/_next/static/chunks/un-autre.js');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(PAGE_ERREUR)).toBeNull();
  });

  it('le refus du chargeur de code recharge aussi : ChunkLoadError rejete, ou les mots de WebKit', () => {
    formationEnAttente();
    const rejet = Object.assign(
      new Error('Failed to load chunk /_next/static/chunks/module-perdu.js'),
      {
        name: 'ChunkLoadError',
      },
    );
    signaler(Object.assign(new Event('unhandledrejection'), { reason: rejet }));
    expect(reload).toHaveBeenCalledTimes(1);
    cleanup();
    sessionStorage.clear();
    formationEnAttente();
    // The words of a case where WebKit lost a file.
    const webkit = new Error(
      'Cannot load http://localhost:3000/_next/static/chunks/module-perdu.js.',
    );
    signaler(new ErrorEvent('error', { error: webkit }));
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('un ChunkLoadError qui ne nomme aucun fichier recharge aussi (m1)', () => {
    formationEnAttente();
    const rejet = Object.assign(new Error('Loading chunk 42 failed.'), { name: 'ChunkLoadError' });
    signaler(Object.assign(new Event('unhandledrejection'), { reason: rejet }));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(PAGE_ERREUR)).toBeNull();
  });

  it('le meme fichier perdu de nouveau apres son rechargement : aucune boucle, la page d erreur de l app, plus de Un instant', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    formationEnAttente();
    perdreUnFichier();
    apresLeRechargement();
    perdreUnFichier();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(screen.getByText(PAGE_ERREUR)).toBeTruthy();
    expect(screen.queryByText(COPY['entree.envoi'])).toBeNull();
  });

  it('un compte par fichier, pas une fenetre : un autre fichier recharge encore, le premier jamais deux fois', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    formationEnAttente();
    perdreUnFichier('/_next/static/chunks/premier.js');
    apresLeRechargement();
    // Another file, right after: a reload again (a window of 60 s showed the error page here).
    perdreUnFichier('/_next/static/chunks/second.js');
    expect(reload).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(PAGE_ERREUR)).toBeNull();
    apresLeRechargement();
    // The first file again, the words of WebKit this time: the same file, never a second reload.
    signaler(
      new ErrorEvent('error', {
        error: new Error('Cannot load http://localhost:3000/_next/static/chunks/premier.js.'),
      }),
    );
    expect(reload).toHaveBeenCalledTimes(2);
    expect(screen.getByText(PAGE_ERREUR)).toBeTruthy();
  });

  it('aucun geste n attend d ecran : un fichier perdu ne recharge rien et laisse la page', () => {
    formationAuRepos();
    perdreUnFichier('/_next/static/chunks/prechargement-de-la-coque.js');
    signaler(
      Object.assign(new Event('unhandledrejection'), {
        reason: Object.assign(new Error('Failed to load chunk /_next/static/chunks/x.js'), {
          name: 'ChunkLoadError',
        }),
      }),
    );
    expect(reload).not.toHaveBeenCalled();
    expect(screen.queryByText(PAGE_ERREUR)).toBeNull();
    expect(screen.getByText(COPY['entree.commencer'])).toBeTruthy();
  });

  it('sans stockage, aucune garde contre une boucle : la page d erreur de l app, sans rechargement', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('stockage refuse');
    });
    formationEnAttente();
    perdreUnFichier();
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByText(PAGE_ERREUR)).toBeTruthy();
  });

  it('une erreur sans rapport avec le build ne recharge rien et laisse la page', () => {
    formationEnAttente();
    perdreUnFichier('https://exemple.test/mesure.js');
    signaler(new ErrorEvent('error', { error: new Error('autre chose') }));
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByText(COPY['entree.envoi'])).toBeTruthy();
  });
});

/** The reader of a lost file's address: also asked again by « Un passé, vingt avenirs ». */
describe('adresseDuFichier : l adresse d un fichier perdu, lue dans un texte', () => {
  it('adresseDuFichier : la parenthese finale de webpack et le point d une phrase tombent', () => {
    expect(
      adresseDuFichier('Loading chunk 7 failed. (error: /_next/static/chunks/0abc12.js)'),
    ).toBe('static/chunks/0abc12.js');
    expect(
      adresseDuFichier('Cannot load http://localhost:3000/_next/static/chunks/0abc12.js.'),
    ).toBe('static/chunks/0abc12.js');
  });

  it('adresseDuFichier : un nom avec un groupe entre parentheses reste entier', () => {
    expect(
      adresseDuFichier(
        'Failed to load chunk /_next/static/chunks/app/(pedagogie)/formation/page-1a.js from module 3',
      ),
    ).toBe('static/chunks/app/(pedagogie)/formation/page-1a.js');
  });
});
