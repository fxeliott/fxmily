// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { act } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToReadableStream } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { CLE_ENTREE, EvenementSchema } from '@/lib/pedagogie/evenements';

/**
 * The entry screen: the entry seen has ONE writer,
 * `commencerFormationAction`, called at the gesture « Commencer », never at a render. The behaviour
 * the string sweep of `ecrivain-entree.test.ts` could not prove: two renders write nothing, one click
 * calls the writer once, with an event its contract accepts.
 * The announcement zone exists from the first render, empty;
 * a rejected network call is caught (the failure said, the button given back); a new try keeps the
 * same event key until a success, so a retry after a lost answer stays one write.
 */
const { commencerMock, refreshMock } = vi.hoisted(() => ({
  commencerMock: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  refreshMock: vi.fn(),
}));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({ commencerFormationAction: commencerMock }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: refreshMock }) }));

import { ATTENTE_DECODAGE_MS, ATTENTE_ECRAN_MS, EntreeCommencer } from './entree-commencer';

afterEach(() => {
  cleanup();
  commencerMock.mockReset();
  refreshMock.mockReset();
});

const bouton = () => screen.getByRole('button', { name: new RegExp(COPY['entree.commencer']) });

describe('Commencer : l unique ecrivain de l entree, au geste seulement', () => {
  it('deux rendus n appellent jamais l ecrivain', () => {
    const { rerender } = render(<EntreeCommencer cle={CLE_ENTREE} />);
    rerender(<EntreeCommencer cle={CLE_ENTREE} />);
    expect(bouton()).toBeTruthy();
    expect(commencerMock).not.toHaveBeenCalled();
  });

  it('un clic l appelle une fois, avec un evenement que le contrat accepte, puis recharge la page', async () => {
    commencerMock.mockResolvedValue({ ok: true });
    render(<EntreeCommencer cle={CLE_ENTREE} />);
    fireEvent.click(bouton());
    // router.refresh() is kept after a success (entree-commencer.tsx gives the measured counts).
    await waitFor(() => expect(refreshMock).toHaveBeenCalledTimes(1));
    expect(commencerMock).toHaveBeenCalledTimes(1);
    const { evenement } = commencerMock.mock.calls[0]![0] as { evenement: unknown };
    const lu = EvenementSchema.parse(evenement);
    expect(lu).toMatchObject({ kind: 'unite_deverrouillee', unitKey: CLE_ENTREE });
  });

  it('un echec ne recharge rien, le dit, et rend le bouton', async () => {
    commencerMock.mockResolvedValue({ ok: false, error: 'invalid_input' });
    render(<EntreeCommencer cle={CLE_ENTREE} />);
    fireEvent.click(bouton());
    // CARTE §4: the status is said before React closes the form's action ; the button is given back (its name, no
    // `aria-disabled`) only then, so both are awaited together. It is never `disabled`, only busy.
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(COPY['entree.echec']);
      expect(bouton().getAttribute('aria-disabled')).toBeNull();
    });
    expect(refreshMock).not.toHaveBeenCalled();
  });
});

describe('Commencer : annonce, reseau, idempotence (L3-bis)', () => {
  it('la zone d annonce existe des le rendu, vide', () => {
    render(<EntreeCommencer cle={CLE_ENTREE} />);
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('un rejet du reseau est attrape : le message, le bouton rendu, rien de recharge', async () => {
    commencerMock.mockRejectedValueOnce(new Error('reseau coupe'));
    render(<EntreeCommencer cle={CLE_ENTREE} />);
    fireEvent.click(bouton());
    // CARTE §4: the status is said before React closes the form's action ; the button is given back (its name, no
    // `aria-disabled`) only then, so both are awaited together. It is never `disabled`, only busy.
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(COPY['entree.echec']);
      expect(bouton().getAttribute('aria-disabled')).toBeNull();
    });
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it('un nouvel essai garde la meme cle d evenement jusqu au succes', async () => {
    commencerMock
      .mockResolvedValueOnce({ ok: false, error: 'invalid_input' })
      .mockResolvedValueOnce({ ok: false, error: 'invalid_input' })
      .mockResolvedValueOnce({ ok: true });
    render(<EntreeCommencer cle={CLE_ENTREE} />);
    for (const appels of [1, 2]) {
      fireEvent.click(bouton());
      await waitFor(() => expect(commencerMock).toHaveBeenCalledTimes(appels));
      // Given back once the send has ended: busy while it sends, never disabled.
      await waitFor(() => expect(bouton().getAttribute('aria-disabled')).toBeNull());
    }
    fireEvent.click(bouton());
    await waitFor(() => expect(commencerMock).toHaveBeenCalledTimes(3));
    const cles = commencerMock.mock.calls.map(
      (c) => (c[0] as { evenement: { eventKey: string } }).evenement.eventKey,
    );
    expect(cles).toHaveLength(3);
    expect(new Set(cles).size).toBe(1);
  });
});

/**
 * The plate holds one image per theme ; the one decoded is the one shown, never the lazy one of
 * the other theme (dark by default, the light image came first: never fetched, it held the press 500 ms).
 */
describe('la plaque decodee : l image du theme qui se voit', () => {
  it('l image paresseuse de l autre theme n est jamais decodee, celle qui se voit l est', () => {
    const cachee = vi.fn(() => Promise.resolve());
    const visible = vi.fn(() => Promise.resolve());
    const plaque = document.createElement('div');
    plaque.className = 'fx-pile-devant';
    for (const [chargement, classe, decode] of [
      ['lazy', 'fx-illu-clair', cachee],
      ['eager', 'fx-illu-sombre', visible],
    ] as const) {
      const img = document.createElement('img');
      img.setAttribute('loading', chargement);
      img.className = classe;
      Object.defineProperty(img, 'decode', { value: decode });
      plaque.append(img);
    }
    document.body.append(plaque);
    try {
      render(<EntreeCommencer cle="entree-fictive" />);
      fireEvent.pointerDown(bouton());
      expect(visible).toHaveBeenCalledTimes(1);
      expect(cachee).not.toHaveBeenCalled();
    } finally {
      plaque.remove();
    }
  });
});

/** The press decodes the image of the plate that travels, and the action waits for the decode. */
describe('la plaque decodee avant l action (W1)', () => {
  it('au pointerdown, l image de la plaque se decode ; l action attend la fin du decodage', async () => {
    commencerMock.mockResolvedValue({ ok: true });
    let finir: () => void = () => {};
    const decode = vi.fn(() => new Promise<void>((r) => (finir = () => r())));
    const plaque = document.createElement('div');
    plaque.className = 'fx-pile-devant';
    const img = document.createElement('img');
    // The image decoded is the one of the theme seen at the press (dark by default), never a bare img.
    img.className = 'fx-illu-sombre';
    Object.defineProperty(img, 'decode', { value: decode });
    plaque.append(img);
    document.body.append(plaque);
    try {
      render(<EntreeCommencer cle="entree-fictive" />);
      fireEvent.pointerDown(bouton());
      expect(decode).toHaveBeenCalledTimes(1);
      fireEvent.click(bouton());
      await new Promise((r) => setTimeout(r, 30));
      expect(commencerMock).not.toHaveBeenCalled();
      finir();
      await waitFor(() => expect(commencerMock).toHaveBeenCalledTimes(1));
      expect(decode).toHaveBeenCalledTimes(1);
    } finally {
      plaque.remove();
    }
  });
});

describe('Commencer avant l hydratation (visuel p8 §5)', () => {
  /**
   * A press on « Commencer » right after the load event did nothing in 60 s, while the
   * same press 3 s after the load worked. A click handler does nothing before React has hydrated the button, and
   * React never replays a click ; a form submission it keeps and replays once hydrated (React 19 form actions). The
   * browser is played here: the server's HTML, its inline scripts run, the press, then the hydration.
   */
  it('un appui fait avant l hydratation est garde, puis joue une fois la page hydratee', async () => {
    commencerMock.mockResolvedValue({ ok: true });
    const flux = await renderToReadableStream(<EntreeCommencer cle={CLE_ENTREE} />);
    await flux.allReady;
    const conteneur = document.createElement('div');
    conteneur.innerHTML = await new Response(flux).text();
    document.body.appendChild(conteneur);
    // The browser runs the inline scripts of the server's page before any bundle: React's own runtime for its forms.
    for (const ecrit of [...conteneur.querySelectorAll('script')]) {
      const code = ecrit.textContent ?? '';
      ecrit.remove();
      new Function('window', 'document', 'addEventListener', 'FormData', code)(
        window,
        document,
        window.addEventListener.bind(window),
        window.FormData,
      );
    }
    conteneur.querySelector('button')!.click();
    expect(commencerMock).not.toHaveBeenCalled();
    let racine: Root | undefined;
    await act(async () => {
      racine = hydrateRoot(conteneur, <EntreeCommencer cle={CLE_ENTREE} />);
    });
    await waitFor(() => expect(commencerMock).toHaveBeenCalledTimes(1));
    act(() => racine!.unmount());
    conteneur.remove();
  });
});

/** The decode never holds the gesture more than 500 ms ; the button is busy, never disabled. */
describe('Commencer sans attente sans fin, sans perdre le focus (visuel p9)', () => {
  it('un decodage jamais tenu : l action part a 500 ms, pas avant', async () => {
    commencerMock.mockResolvedValue({ ok: true });
    const decode = vi.fn(() => new Promise<void>(() => {}));
    const plaque = document.createElement('div');
    plaque.className = 'fx-pile-devant';
    const img = document.createElement('img');
    // The image decoded is the one of the theme seen at the press (dark by default), never a bare img.
    img.className = 'fx-illu-sombre';
    Object.defineProperty(img, 'decode', { value: decode });
    plaque.append(img);
    document.body.append(plaque);
    try {
      render(<EntreeCommencer cle="entree-fictive" />);
      const debut = performance.now();
      fireEvent.click(bouton());
      await new Promise((r) => setTimeout(r, ATTENTE_DECODAGE_MS / 2));
      expect(commencerMock).not.toHaveBeenCalled();
      await waitFor(() => expect(commencerMock).toHaveBeenCalledTimes(1), {
        timeout: ATTENTE_DECODAGE_MS * 6,
      });
      expect(performance.now() - debut).toBeGreaterThanOrEqual(ATTENTE_DECODAGE_MS - 50);
      expect(decode).toHaveBeenCalledTimes(1);
    } finally {
      plaque.remove();
    }
  });

  it('pendant l envoi il reste focusable (aria-disabled), un second appui est refuse, apres l echec le focus est sur lui', async () => {
    let repondre: (r: unknown) => void = () => {};
    commencerMock.mockImplementationOnce(() => new Promise((r) => (repondre = r)));
    render(<EntreeCommencer cle={CLE_ENTREE} />);
    const b = bouton() as HTMLButtonElement;
    b.focus();
    fireEvent.click(b);
    await waitFor(() => expect(commencerMock).toHaveBeenCalledTimes(1));
    expect(b.getAttribute('aria-disabled')).toBe('true');
    expect(b.disabled).toBe(false);
    expect(b.textContent).toContain(COPY['entree.envoi']);
    fireEvent.click(b);
    repondre({ ok: false, error: 'invalid_input' });
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(COPY['entree.echec']);
      expect(b.getAttribute('aria-disabled')).toBeNull();
    });
    expect(commencerMock).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(b);
  });
});

/** The theme is read at the press, not from the loading attribute of the last render. */
describe('la plaque decodee suit le theme vu a l appui (m3)', () => {
  it('apres un passage en clair sans nouveau rendu, l image claire est decodee, pas la sombre', () => {
    const claire = vi.fn(() => Promise.resolve());
    const sombre = vi.fn(() => Promise.resolve());
    const plaque = document.createElement('div');
    plaque.className = 'fx-pile-devant';
    // The attributes of a render made in dark: the light image still lazy, the dark one eager.
    for (const [chargement, classe, decode] of [
      ['lazy', 'fx-illu-clair', claire],
      ['eager', 'fx-illu-sombre', sombre],
    ] as const) {
      const img = document.createElement('img');
      img.setAttribute('loading', chargement);
      img.className = classe;
      Object.defineProperty(img, 'decode', { value: decode });
      plaque.append(img);
    }
    document.body.append(plaque);
    document.documentElement.classList.add('light');
    try {
      render(<EntreeCommencer cle="entree-fictive" />);
      fireEvent.pointerDown(bouton());
      expect(claire).toHaveBeenCalledTimes(1);
      expect(sombre).not.toHaveBeenCalled();
    } finally {
      document.documentElement.classList.remove('light');
      plaque.remove();
    }
  });
});

/**
 * The safety net: in WebKit on a slow page, the transition of « Commencer » stayed
 * suspended after a successful action, the entry on « Un instant » without end. After a success, if the entry is still
 * there (the next screen has not come), one reload ; the server renders the step reached.
 */
describe('le filet : l ecran qui ne vient pas apres un succes (V5-FIX-2c)', () => {
  /** ATTENTE_ECRAN_MS written out: the red pass plays these tests on the code without the safety net. */
  const DELAI = 8_000;
  const reload = vi.fn();
  const vider = () =>
    act(async () => {
      for (let i = 0; i < 20; i++) await Promise.resolve();
    });
  const avancer = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal('location', Object.assign(new URL(window.location.href), { reload }));
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    reload.mockReset();
  });
  async function appuyer(reponse: unknown) {
    commencerMock.mockResolvedValue(reponse);
    render(<EntreeCommencer cle={CLE_ENTREE} />);
    fireEvent.click(bouton());
    await vider();
    expect(commencerMock).toHaveBeenCalledTimes(1);
  }
  it('le module ne vient pas : un seul rechargement, au bout du delai et pas avant', async () => {
    await appuyer({ ok: true });
    await avancer(DELAI - 1);
    expect(reload).not.toHaveBeenCalled();
    await avancer(1);
    expect(reload).toHaveBeenCalledTimes(1);
    await avancer(DELAI * 5);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(ATTENTE_ECRAN_MS).toBe(DELAI);
  });
  it('l ecran vient, l entree quitte la page : aucun rechargement', async () => {
    await appuyer({ ok: true });
    cleanup();
    await avancer(DELAI * 5);
    expect(reload).not.toHaveBeenCalled();
  });
  it('le membre quitte l entree pendant l envoi : la page atteinte ne se recharge pas', async () => {
    let repondre: (r: unknown) => void = () => {};
    commencerMock.mockReturnValue(
      new Promise((ok) => {
        repondre = ok;
      }),
    );
    render(<EntreeCommencer cle={CLE_ENTREE} />);
    fireEvent.click(bouton());
    await vider();
    expect(commencerMock).toHaveBeenCalledTimes(1);
    cleanup();
    repondre({ ok: true });
    await vider();
    await avancer(DELAI * 5);
    expect(reload).not.toHaveBeenCalled();
  });

  it('un echec ne recharge rien, meme longtemps apres : le message reste', async () => {
    await appuyer({ ok: false, error: 'invalid_input' });
    await avancer(DELAI * 5);
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toBe(COPY['entree.echec']);
  });
});
