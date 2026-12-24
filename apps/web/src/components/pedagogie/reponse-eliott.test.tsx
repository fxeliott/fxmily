// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * What a member sees of the owner's answers: the real components, their reads and their two actions driven. Fictive
 * texts only.
 */
const { carteMock, recuesMock, demanderMock, lueMock, rapporter } = vi.hoisted(() => ({
  carteMock: vi.fn(),
  recuesMock: vi.fn(),
  demanderMock: vi.fn(),
  lueMock: vi.fn(),
  rapporter: vi.fn(),
}));
vi.mock('@/lib/pedagogie/reponse-eliott', () => ({
  echangeDeLaCarte: carteMock,
  reponsesRecues: recuesMock,
}));
vi.mock('@/app/(pedagogie)/formation/reponse-eliott-actions', () => ({
  demanderAEliottAction: demanderMock,
  marquerLueAction: lueMock,
}));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur: rapporter }));

import { ReponseEliottAccueil, ReponseEliottCarte } from './reponse-eliott';

const mot = (o: Record<string, unknown> = {}) => ({
  id: 'mot-1',
  texte: 'Mot fictif d’Eliott.\nSeconde ligne <b>brute</b>.',
  le: new Date('2026-01-10T23:30:00.000Z'),
  corrigee: false,
  lue: false,
  ...o,
});
const echange = (o: Record<string, unknown> = {}) => ({
  sienne: 'Sa réponse fictive',
  niveau: null,
  demandee: false,
  reponse: null,
  ...o,
});
const recue = (o: Record<string, unknown> = {}) => ({
  reponse: mot(),
  question: 'Question fictive',
  sienne: 'Sa réponse fictive',
  niveau: null,
  lien: { href: '/formation/m/la-carte', titre: 'La carte fictive' },
  ...o,
});
const CARTE = { userId: 'u', questionKey: 'm.q' };
const surLaCarte = async () => render(await ReponseEliottCarte(CARTE));
const surLAccueil = async () => render(await ReponseEliottAccueil({ userId: 'u' }));

/** What the browser says of the screen: nothing until `montrer()`. */
let montrer: () => void;
beforeEach(() => {
  vi.resetAllMocks();
  lueMock.mockResolvedValue(undefined);
  const vues: (() => void)[] = [];
  montrer = () => act(() => vues.forEach((v) => v()));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      actif = true;
      constructor(dire: (e: { isIntersecting: boolean }[]) => void) {
        dire([{ isIntersecting: false }]);
        vues.push(() => this.actif && dire([{ isIntersecting: true }]));
      }
      observe() {}
      unobserve() {}
      disconnect() {
        this.actif = false;
      }
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('dans la carte', () => {
  it('éteint, ou sans réponse écrite : rien', async () => {
    carteMock.mockResolvedValue(null);
    expect((await surLaCarte()).container.innerHTML).toBe('');
    expect(carteMock).toHaveBeenCalledWith('u', 'm.q');
  });

  it('une lecture qui échoue n’arrête jamais la carte : elle est rapportée', async () => {
    carteMock.mockRejectedValue(new Error('base'));
    expect((await surLaCarte()).container.innerHTML).toBe('');
    expect(rapporter).toHaveBeenCalledOnce();
  });

  it('il demande, une fois : « Envoyé à Eliott. », sans bouton ni délai promis', async () => {
    carteMock.mockResolvedValue(echange());
    demanderMock.mockResolvedValue({ ok: true });
    await surLaCarte();
    const bouton = screen.getByRole('button', { name: 'Demander à Eliott' });
    fireEvent.click(bouton);
    fireEvent.click(bouton);
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Envoyé à Eliott.'));
    expect(demanderMock).toHaveBeenCalledExactlyOnceWith({ questionKey: 'm.q' });
    expect(screen.queryByRole('button')).toBeNull();
    // The button that held the focus has left the page.
    expect(document.activeElement).toBe(screen.getByRole('status'));
    expect(document.body.textContent).not.toMatch(/bientôt|jour|heure|semaine|vite/i);
  });

  it('déjà demandé : il le lit, sans que le focus bouge', async () => {
    carteMock.mockResolvedValue(echange({ demandee: true }));
    await surLaCarte();
    expect(screen.getByRole('status').textContent).toBe('Envoyé à Eliott.');
    expect(screen.queryByRole('button')).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it.each([
    ['le serveur refuse', () => demanderMock.mockResolvedValue({ ok: false })],
    ['le réseau coupe', () => demanderMock.mockRejectedValue(new TypeError('Failed to fetch'))],
  ])('%s : rien n’est parti, et il peut réessayer', async (_, panne) => {
    carteMock.mockResolvedValue(echange());
    panne();
    await surLaCarte();
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/Rien n'est parti/));
    demanderMock.mockResolvedValue({ ok: true });
    fireEvent.click(screen.getByRole('button', { name: 'Demander à Eliott' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Envoyé à Eliott.'));
  });

  it('la réponse d’Eliott est sous la sienne, en texte seul, datée à Paris', async () => {
    carteMock.mockResolvedValue(echange({ demandee: true, reponse: mot() }));
    const { container } = await surLaCarte();
    const tout = container.textContent ?? '';
    expect(tout.indexOf('Sa réponse fictive')).toBeGreaterThan(-1);
    expect(tout.indexOf('Sa réponse fictive')).toBeLessThan(tout.indexOf('Mot fictif d’Eliott.'));
    expect(tout).toContain('<b>brute</b>');
    expect(tout).toContain('Le 11/01/2026');
    expect(screen.queryByRole('button')).toBeNull();
    // The line of the home lands here.
    expect(container.querySelector('#reponse-d-eliott')).not.toBeNull();
  });

  it('corrigée, elle le dit', async () => {
    carteMock.mockResolvedValue(echange({ reponse: mot({ corrigee: true }) }));
    expect((await surLaCarte()).container.textContent).toContain('Corrigée le 11/01/2026');
  });

  it('elle est lue quand elle entre à l’écran, une seule fois, jamais avant', async () => {
    carteMock.mockResolvedValue(echange({ reponse: mot() }));
    await surLaCarte();
    expect(lueMock).not.toHaveBeenCalled();
    montrer();
    montrer();
    expect(lueMock).toHaveBeenCalledExactlyOnceWith({ reponseId: 'mot-1', rafraichir: true });
  });

  it('déjà lue, rien ne repart', async () => {
    carteMock.mockResolvedValue(echange({ reponse: mot({ lue: true }) }));
    await surLaCarte();
    montrer();
    expect(lueMock).not.toHaveBeenCalled();
  });

  // His words of distress, stored: the numbers come first, whatever stands under them.
  it.each([
    ['avant de demander', echange({ niveau: 'high' })],
    ['après avoir demandé', echange({ niveau: 'high', demandee: true })],
    ['avec la réponse d’Eliott', echange({ niveau: 'high', reponse: mot() })],
  ])('en détresse, %s : l’aide est au-dessus', async (_, e) => {
    carteMock.mockResolvedValue(e);
    const { container } = await surLaCarte();
    const section = container.querySelector('.fx-eliott')!;
    expect(section.firstElementChild?.className).toBe('fx-aide');
    expect(section.querySelector('a[href="tel:3114"]')).not.toBeNull();
  });
});

describe('sur l’accueil', () => {
  it('rien à lire : rien', async () => {
    recuesMock.mockResolvedValue([recue({ reponse: mot({ lue: true }) })]);
    expect((await surLAccueil()).container.innerHTML).toBe('');
  });

  it('une réponse l’attend : une ligne, vers elle dans sa carte', async () => {
    recuesMock.mockResolvedValue([recue()]);
    await surLAccueil();
    const lien = screen.getByRole('link', { name: /Eliott t'a répondu\s*La carte fictive/ });
    expect(lien.getAttribute('href')).toBe('/formation/m/la-carte#reponse-d-eliott');
    // The line does not count as reading.
    montrer();
    expect(lueMock).not.toHaveBeenCalled();
  });

  it('une réponse à un texte écrit hors d’une carte se lit ici, et ne s’en va pas pendant qu’il la lit', async () => {
    recuesMock.mockResolvedValue([recue({ lien: null })]);
    const { container } = await surLAccueil();
    expect(container.querySelector('details')?.open).toBe(false);
    expect(container.textContent).toContain('Question fictive');
    montrer();
    expect(lueMock).toHaveBeenCalledExactlyOnceWith({ reponseId: 'mot-1', rafraichir: false });
  });

  it('lue, elle se relit d’un geste, sans être annoncée', async () => {
    recuesMock.mockResolvedValue([recue({ lien: null, reponse: mot({ lue: true }) })]);
    const { container } = await surLAccueil();
    expect(container.querySelector('summary')?.textContent).toBe("Relire ce qu'Eliott t'a écrit");
    expect(container.querySelector('details')?.textContent).toContain('Mot fictif d’Eliott.');
  });

  it('une lecture qui échoue n’arrête jamais l’accueil', async () => {
    recuesMock.mockRejectedValue(new Error('base'));
    expect((await surLAccueil()).container.innerHTML).toBe('');
    expect(rapporter).toHaveBeenCalledOnce();
  });
});
