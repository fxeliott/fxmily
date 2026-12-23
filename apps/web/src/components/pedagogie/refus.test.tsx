// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** « J'ai dit non » as a member meets it: the real block, its read and its two actions driven. */
const { lireMock, noterMock, annulerMock, rapporter } = vi.hoisted(() => ({
  lireMock: vi.fn(),
  noterMock: vi.fn(),
  annulerMock: vi.fn(),
  rapporter: vi.fn(),
}));
vi.mock('@/lib/pedagogie/refus', () => ({ refusDuMembre: lireMock }));
vi.mock('@/app/(pedagogie)/formation/refus-actions', () => ({
  noterRefusAction: noterMock,
  annulerRefusAction: annulerMock,
}));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur: rapporter }));

import { PAIRES } from '@/lib/pedagogie/refus-mots';

import { RefusAccueil } from './refus';

const bloc = async () => render(await RefusAccueil({ userId: 'u' }));
const porte = (nom: string) => screen.getByRole('button', { name: nom });
const liste = () => screen.getByRole<HTMLSelectElement>('combobox', { name: 'La paire' });
const dit = () => screen.getByRole('status').textContent;

beforeEach(() => {
  vi.resetAllMocks();
  lireMock.mockResolvedValue({ paires: ['GBPUSD', 'USDCAD'], sept: 0 });
  noterMock.mockResolvedValue({ ok: true, jour: '2026-03-18', neuf: true });
  annulerMock.mockResolvedValue({ ok: true });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('éteint, ou la carte pas finie : rien du tout', async () => {
  lireMock.mockResolvedValue(null);
  expect((await bloc()).container.innerHTML).toBe('');
  expect(lireMock).toHaveBeenCalledWith('u');
});

it('une lecture qui échoue n’arrête jamais l’accueil : elle est rapportée', async () => {
  lireMock.mockRejectedValue(new Error('base'));
  expect((await bloc()).container.innerHTML).toBe('');
  expect(rapporter).toHaveBeenCalledOnce();
});

describe('une touche', () => {
  it('sa dernière paire est déjà là : toucher la porte enregistre, sans autre étape', async () => {
    await bloc();
    expect(liste().value).toBe('GBPUSD');
    fireEvent.click(porte('Même pari'));
    await waitFor(() => expect(dit()).toBe('Noté : GBPUSD, Même pari.'));
    expect(noterMock).toHaveBeenCalledExactlyOnceWith({ paire: 'GBPUSD', porte: 'meme-pari' });
    // No free text anywhere.
    expect(document.querySelector('textarea, input')).toBeNull();
  });

  it('ses paires d’abord, puis toutes les autres, chacune une fois', async () => {
    await bloc();
    const options = [...liste().options].map((o) => o.value);
    expect(options.slice(0, 3)).toEqual(['GBPUSD', 'USDCAD', 'EURUSD']);
    expect([...options].sort()).toEqual([...PAIRES].sort());
  });

  it('la première fois, il choisit la paire : jamais une paire devinée à sa place', async () => {
    lireMock.mockResolvedValue({ paires: [], sept: 0 });
    await bloc();
    fireEvent.click(porte('Marge'));
    expect(noterMock).not.toHaveBeenCalled();
    expect(dit()).toBe("Choisis d'abord la paire.");
    expect(document.activeElement).toBe(liste());
    fireEvent.change(liste(), { target: { value: 'EURGBP' } });
    fireEvent.click(porte('Marge'));
    await waitFor(() => expect(dit()).toBe('Noté : EURGBP, Marge.'));
  });

  it('deux touches trop vite : un seul envoi', async () => {
    await bloc();
    // In one instant: the screen has not been drawn again between them.
    act(() => {
      porte('Biais').click();
      porte('Biais').click();
      porte('Marge').click();
    });
    await waitFor(() => expect(dit()).toBe('Noté : GBPUSD, Biais.'));
    // Again once noted: « Annuler » stays, nothing more is sent.
    fireEvent.click(porte('Biais'));
    expect(porte('Annuler')).toBeTruthy();
    expect(noterMock).toHaveBeenCalledOnce();
  });

  it('déjà noté aujourd’hui : il le lit, et rien ne s’annule', async () => {
    noterMock.mockResolvedValue({ ok: true, jour: '2026-03-18', neuf: false });
    await bloc();
    fireEvent.click(porte('Biais'));
    await waitFor(() => expect(dit()).toBe("Déjà noté aujourd'hui : GBPUSD, Biais."));
    expect(screen.queryByRole('button', { name: 'Annuler' })).toBeNull();
  });

  it.each([
    ['le serveur refuse', () => noterMock.mockResolvedValue({ ok: false })],
    ['le réseau coupe', () => noterMock.mockRejectedValue(new TypeError('Failed to fetch'))],
  ])('%s : il le lit, et peut réessayer', async (_, panne) => {
    panne();
    await bloc();
    fireEvent.click(porte('Biais'));
    await waitFor(() => expect(dit()).toMatch(/Rien n'est parti/));
    noterMock.mockResolvedValue({ ok: true, jour: '2026-03-18', neuf: true });
    fireEvent.click(porte('Biais'));
    await waitFor(() => expect(dit()).toBe('Noté : GBPUSD, Biais.'));
  });

  it('la page est périmée : un bouton pour la recharger', async () => {
    noterMock.mockRejectedValue(Object.assign(new Error('x'), { name: 'UnrecognizedActionError' }));
    await bloc();
    fireEvent.click(porte('Biais'));
    expect(await screen.findByRole('button', { name: 'Recharger la page' })).toBeTruthy();
  });
});

describe('« Annuler »', () => {
  it('retire le refus qu’il vient de noter, même s’il a changé de paire depuis', async () => {
    await bloc();
    fireEvent.click(porte('Biais'));
    const annuler = await screen.findByRole('button', { name: 'Annuler' });
    fireEvent.change(liste(), { target: { value: 'EURUSD' } });
    annuler.focus();
    fireEvent.click(annuler);
    await waitFor(() => expect(dit()).toBe('Annulé.'));
    expect(annulerMock).toHaveBeenCalledExactlyOnceWith({
      paire: 'GBPUSD',
      porte: 'biais',
      jour: '2026-03-18',
    });
    expect(screen.queryByRole('button', { name: 'Annuler' })).toBeNull();
    // The button that held the focus has left the page.
    expect(document.activeElement).toBe(screen.getByRole('status'));
  });

  it('l’envoi échoue : le refus est encore noté, « Annuler » reste', async () => {
    annulerMock.mockResolvedValue({ ok: false });
    await bloc();
    fireEvent.click(porte('Biais'));
    fireEvent.click(await screen.findByRole('button', { name: 'Annuler' }));
    await waitFor(() => expect(dit()).toMatch(/Rien n'est parti/));
    expect(porte('Annuler')).toBeTruthy();
  });

  it('part au bout de quelques secondes, le refus reste noté', async () => {
    await bloc();
    vi.useFakeTimers();
    fireEvent.click(porte('Biais'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(porte('Annuler')).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(screen.queryByRole('button', { name: 'Annuler' })).toBeNull();
    expect(dit()).toBe('Noté : GBPUSD, Biais.');
    expect(annulerMock).not.toHaveBeenCalled();
  });
});

describe('ses sept derniers jours', () => {
  it('une ligne, un nombre : ni félicitation, ni but, ni comparaison', async () => {
    lireMock.mockResolvedValue({ paires: ['GBPUSD'], sept: 4 });
    const { container } = await bloc();
    expect(screen.getByText('Ces sept derniers jours, tu as dit non 4 fois.')).toBeTruthy();
    expect(container.textContent).not.toMatch(/bravo|bien joué|félicit|objectif|score|record|!/i);
  });

  it('aucun : aucune ligne', async () => {
    const { container } = await bloc();
    expect(container.textContent).not.toMatch(/derniers jours/);
  });
});
