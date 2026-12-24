// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  bougiesSynthetiques,
  exerciceSynthetique,
} from '@/lib/pedagogie/pratique/exercice-synthetique';

import { PratiqueJeu } from './pratique-jeu';

// The page of one exercise: what it sends when the last decision locks, and the way out. SYNTHETIC fixtures. The device
// says « reduced motion »: every drawing at its final state, the correction without the film.
const m = vi.hoisted(() => ({ jouer: vi.fn(async (_: unknown) => ({ ok: true })) }));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  jouerPratiqueAction: m.jouer,
  expliquerErreurAction: vi.fn(),
}));
beforeEach(() => {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (requete: string) =>
      ({
        matches: requete.includes('reduce'),
        media: requete,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList,
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  m.jouer.mockClear();
});

const monter = (suivant: string | null = 'exercice-suivant') =>
  render(
    <PratiqueJeu
      exercice={exerciceSynthetique()}
      bougies={bougiesSynthetiques()}
      suivant={suivant}
    />,
  );
const bouton = (nom: string | RegExp) => screen.getByRole('button', { name: nom });
const decider = (option: string, certitude = 'Plutôt sûr') => {
  fireEvent.click(bouton(option));
  fireEvent.click(bouton(certitude));
};
const quatre = () => {
  decider('Option un-b');
  decider('Zone A');
  decider('Option trois-b');
  decider('Option quatre-a', 'Certain');
};
const jusquALaFin = () => {
  fireEvent.click(bouton('Voir la semaine'));
  const continuer = screen.queryByRole('button', { name: 'Continuer' });
  if (continuer) fireEvent.click(continuer);
};
const envoye = (i = 0) =>
  (m.jouer.mock.calls[i]![0] as { evenement: Record<string, unknown> }).evenement;

describe('PratiqueJeu', () => {
  it('rien ne part avant la derniere decision ; puis une fois, ses choix par rang et ses certitudes', () => {
    monter();
    decider('Option un-b');
    decider('Zone A');
    decider('Option trois-b');
    expect(m.jouer).not.toHaveBeenCalled();
    decider('Option quatre-a', 'Certain');
    expect(m.jouer).toHaveBeenCalledTimes(1);
    const e = envoye();
    expect(e).toMatchObject({ kind: 'exercice_joue', unitKey: 'pratique' });
    expect(e.payload).toEqual({
      exercice: 'pratique',
      id: exerciceSynthetique().id,
      choix: [1, 0, 1, 0],
      certitudes: ['plutot', 'plutot', 'plutot', 'certain'],
      version: 1,
    });
    jusquALaFin();
    expect(m.jouer).toHaveBeenCalledTimes(1);
  });

  it('deux onglets : deux parties, deux cles', () => {
    monter();
    quatre();
    cleanup();
    monter();
    quatre();
    expect(envoye(0).eventKey).not.toBe(envoye(1).eventKey);
  });

  it('la fin rend la main : le suivant en bouton plein, la liste en calme, seulement a la toute fin', () => {
    monter();
    quatre();
    expect(screen.queryByRole('link', { name: 'Exercice suivant' })).toBeNull();
    jusquALaFin();
    const suivant = screen.getByRole('link', { name: 'Exercice suivant' });
    expect(suivant).toHaveAttribute('href', '/formation/pratique/exercice-suivant');
    expect(suivant).toHaveClass('fx-btn');
    expect(screen.getByRole('link', { name: 'Retour à la pratique' })).toHaveClass('fx-btn-calme');
    const pleins = [...document.querySelectorAll('.fx-btn:not(.fx-btn-calme)')];
    expect(pleins).toEqual([suivant]);
  });

  it('le dernier exercice : la liste seule, en bouton plein', () => {
    monter(null);
    quatre();
    jusquALaFin();
    expect(screen.queryByRole('link', { name: 'Exercice suivant' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Retour à la pratique' })).toHaveAttribute(
      'href',
      '/formation/pratique',
    );
  });
});
