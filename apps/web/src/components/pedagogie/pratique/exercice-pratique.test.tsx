// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Exercice } from '@/lib/pedagogie/pratique/exercice';
import {
  bougiesSynthetiques,
  exerciceSynthetique,
} from '@/lib/pedagogie/pratique/exercice-synthetique';

import { ExercicePratique } from './exercice-pratique';

// certitude.tsx carries the server action of « why I was wrong », never called here: the database stays out of the test.
vi.mock('@/app/(pedagogie)/formation/actions', () => ({ expliquerErreurAction: vi.fn() }));

// SYNTHETIC fixtures only: the repository of the app is public. The device says « reduced motion » in every test but
// the ones that give the motion back (the setup's matchMedia says the opposite, so it is replaced here).
const reduire = (reduit: boolean) =>
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (requete: string) =>
      ({
        matches: reduit && requete.includes('reduce'),
        media: requete,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList,
  );
beforeEach(() => {
  reduire(true);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const monter = (exercice: Exercice = exerciceSynthetique()) =>
  render(<ExercicePratique exercice={exercice} bougies={bougiesSynthetiques()} />);
const bouton = (nom: string | RegExp) => screen.getByRole('button', { name: nom });
const decider = (option: string, certitude = 'Plutôt sûr') => {
  fireEvent.click(bouton(option));
  fireEvent.click(bouton(certitude));
};
const quatre = (
  e1 = 'Option un-b',
  e2 = 'Zone A',
  e3 = 'Option trois-b',
  e4 = 'Option quatre-a',
) => {
  decider(e1);
  decider(e2);
  decider(e3);
  decider(e4, 'Certain');
};
const ps = (el: Element) =>
  [...el.querySelectorAll<SVGGElement>('.fx-bougie[data-pas]')].map((g) =>
    g.style.getPropertyValue('--p'),
  );
/** Motion permitted, the frames in the test's hand: `cadre()` runs the one frame asked for, if any. */
const mouvementPermis = () => {
  reduire(false);
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  let attente: FrameRequestCallback | null = null;
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => {
    attente = f;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {
    attente = null;
  });
  return () =>
    act(() => {
      const f = attente;
      attente = null;
      f?.(performance.now());
    });
};

describe('ExercicePratique', () => {
  it('la decision se verrouille avec sa certitude, reste ecrite et ne se change plus', () => {
    monter();
    decider('Option un-b');
    expect(screen.getByRole('heading', { name: 'Question deux' })).toBeInTheDocument();
    const liste = screen.getByRole('heading', { name: 'Tes décisions' }).parentElement!;
    expect(liste).toHaveTextContent('Question un');
    expect(liste).toHaveTextContent('Option un-b');
    expect(liste).toHaveTextContent('Plutôt sûr');
    expect(screen.queryByRole('button', { name: 'Option un-b' })).toBeNull();
    expect(liste.querySelector('button')).toBeNull();
  });

  it('la certitude est exigee : un choix seul ne verrouille rien, une certitude sans choix non plus', () => {
    monter();
    fireEvent.click(bouton('Certain'));
    expect(bouton('Certain')).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(bouton('Option un-a'));
    expect(bouton('Option un-a')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { name: 'Question un' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Tes décisions' })).toBeNull();
    expect(bouton('Certain')).not.toHaveAttribute('aria-disabled');
  });

  it('l avancee dit la decision en cours et ses quatre segments', () => {
    const { container } = monter();
    expect(screen.getByText('Décision 1 sur 4')).toBeInTheDocument();
    decider('Option un-b');
    expect(screen.getByText('Décision 2 sur 4')).toBeInTheDocument();
    const segments = [...container.querySelectorAll('.fx-pratique-segments > li')];
    expect(segments.map((s) => s.getAttribute('data-etat'))).toEqual(['fait', 'ici', null, null]);
  });

  it('la zone se choisit en touchant sa bande', () => {
    monter();
    decider('Option un-b');
    const bandes = screen.getAllByRole('button', { name: /^Zone [ABC]$/ });
    expect(bandes).toHaveLength(3);
    fireEvent.click(bouton('Zone B'));
    expect(bouton('Zone B')).toHaveAttribute('aria-pressed', 'true');
    expect(bouton('Zone B')).toHaveAccessibleDescription('Zone temoin du milieu');
  });

  it('le film ne part pas avant les quatre ; la note du processus s affiche avant lui', () => {
    monter();
    decider('Option un-b');
    decider('Zone A');
    decider('Option trois-b');
    expect(screen.queryByRole('button', { name: 'Voir la semaine' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'La semaine qui a suivi' })).toBeNull();
    decider('Option quatre-a', 'Certain');
    expect(screen.getByRole('heading', { name: 'La note de ton processus' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'La semaine qui a suivi' })).toBeNull();
    expect(screen.getByText('4 sur 4')).toBeInTheDocument();
    expect(screen.getByText('décisions suivent le plan')).toBeInTheDocument();
    expect(screen.getByText('Regle temoin deux')).toBeInTheDocument();
    fireEvent.click(bouton('Voir la semaine'));
    expect(screen.getByRole('heading', { name: 'La semaine qui a suivi' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'La note de ton processus' })).toBeNull();
  });

  it('mouvement reduit : chaque bougie a son etat final, la correction suit le film sans attendre', () => {
    const { container } = monter();
    expect(ps(container).length).toBeGreaterThan(0);
    expect(ps(container).every((p) => p === '1')).toBe(true);
    quatre();
    fireEvent.click(bouton('Voir la semaine'));
    expect(ps(container).every((p) => p === '1')).toBe(true);
    expect(screen.getByRole('heading', { name: 'Le pas le plus délicat' })).toBeInTheDocument();
  });

  it('mouvement permis : les bougies naissent de zero et la correction attend la fin du film', () => {
    mouvementPermis();
    const { container } = monter();
    expect(ps(container).every((p) => p === '0')).toBe(true);
    quatre();
    fireEvent.click(bouton('Voir la semaine'));
    expect(screen.queryByRole('heading', { name: 'Le pas le plus délicat' })).toBeNull();
    expect(bouton('Rejouer')).toBeInTheDocument();
  });

  it('les naissances suivent l horloge : un cadre en retard saute a l etat juste, sans aucun cadre l etat final arrive', () => {
    const cadre = mouvementPermis();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
    const { container } = monter();
    const large = () => ps(container.querySelector('.fx-pratique-camera')!);
    expect(large().every((p) => p === '0')).toBe(true);
    // One frame, late: 100 ms have passed. The daily candles are born 16 ms apart, 240 ms each.
    act(() => {
      vi.advanceTimersByTime(100);
    });
    cadre();
    expect(Number(large()[0])).toBeCloseTo(100 / 240, 6);
    expect(Number(large()[6])).toBeCloseTo(4 / 240, 6);
    expect(large()[7]).toBe('0');
    // Not one frame more (a tab in the background): the clock alone brings every candle whole.
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(large().every((p) => p === '1')).toBe(true);
    quatre();
    fireEvent.click(bouton('Voir la semaine'));
    const film = () => ps(container.querySelector('.fx-pratique-film')!);
    expect(film().length).toBeGreaterThan(0);
    expect(screen.queryByRole('heading', { name: 'Le pas le plus délicat' })).toBeNull();
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(film().every((p) => p === '1')).toBe(true);
    expect(screen.getByRole('heading', { name: 'Le pas le plus délicat' })).toBeInTheDocument();
  });

  it('la phrase de l ouverture vient du fichier, coupee par [...] ; mouvement reduit : ecrite sous le graphique', () => {
    const ex = exerciceSynthetique();
    monter({
      ...ex,
      marche: {
        ...ex.marche,
        film: { ...ex.marche.film, ouverture: { minute: '01:03:20', mots: 3 } },
      },
    });
    quatre();
    fireEvent.click(bouton('Voir la semaine'));
    expect(screen.getByText('Citation temoin trois [...]')).toBeInTheDocument();
  });

  it('la correction remonte au PREMIER pas qui s ecarte et cite ses phrases a leur minute', () => {
    const { container } = monter();
    quatre('Option un-a', 'Zone A', 'Option trois-d');
    fireEvent.click(bouton('Voir la semaine'));
    expect(
      screen.getByRole('heading', { name: "Là où ta lecture s'écarte du plan" }),
    ).toBeInTheDocument();
    expect(screen.getByText('Citation temoin un.')).toBeInTheDocument();
    expect(screen.getByText('à 01:05 de son analyse')).toBeInTheDocument();
    expect(screen.queryByText('Citation temoin trois, premiere.')).toBeNull();
    const ici = container.querySelector('.fx-pratique-cadran [data-ici]')!;
    expect(ici).toHaveTextContent('Ce passage');
    expect(ici.closest('tr')).toHaveTextContent('Décision à revoir');
    // His written decisions stay in view during the correction.
    expect(screen.getByRole('heading', { name: 'Tes décisions' }).parentElement).toHaveTextContent(
      'Option trois-d',
    );
  });

  it('toutes justes : ses phrases sur le pas le plus difficile, puis le meme pari sans note', () => {
    const { container } = monter();
    quatre();
    fireEvent.click(bouton('Voir la semaine'));
    expect(screen.getByText('Citation temoin trois, premiere.')).toBeInTheDocument();
    expect(screen.getByText('à 1:03:20 de son analyse')).toBeInTheDocument();
    expect(
      container.querySelector('.fx-pratique-cadran [data-ici]')!.closest('tr'),
    ).toHaveTextContent('Décision conforme');
    fireEvent.click(bouton('Continuer'));
    expect(screen.getByRole('heading', { name: 'Le même pari' })).toBeInTheDocument();
    expect(screen.queryByText('Citation temoin de la suite.')).toBeNull();
    fireEvent.click(bouton("Voir ce qu'il a fait"));
    expect(screen.getByText('Citation temoin de la suite.')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/€|\$|solde|\bgain/i);
  });
});
