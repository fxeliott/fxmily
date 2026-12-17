// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import {
  HAUTEUR,
  hauteurA,
  PRODUIT,
  SOMMET,
  VENDRE,
} from '@/lib/pedagogie/gravure/a-carte3-deux-chemins';

import { Schema } from './analogie-carte-3';

const K = 'schema.analogie-carte-3';
function poserLAnalogie() {
  const { container } = render(
    <aside data-formation="" className="fx-analogie">
      <Schema id="analogie-carte-3" lignes={[]} texte="" attributs={{}} carte={3} videoId={null} />
    </aside>,
  );
  const racine = container.querySelector<HTMLElement>('.fx-tenue')!;
  const regle = container.querySelector<HTMLInputElement>('input[type="range"]')!;
  return {
    container,
    racine,
    regle,
    tenirA: (v: number) => fireEvent.input(regle, { target: { value: String(v) } }),
    lire: (nom: string) => Number(racine.style.getPropertyValue(nom)),
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Reduced motion unless a test allows it: the drawings are whole and still. */
beforeEach(() => {
  vi.stubGlobal('matchMedia', (requete: string) => ({
    matches: requete.includes('reduce'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

describe('carte 3, l analogie des deux reunions, tenue', () => {
  it('au repos le dessin est entier : cinq ans, les deux courbes, leur lumiere, une seule image nommee', () => {
    const { container, lire, regle } = poserLAnalogie();
    expect([lire('--fx-t'), regle.value]).toEqual([1, '100']);
    for (const nom of ['vendre', 'produit', 'entre-vendre', 'entre-produit'])
      expect([
        nom,
        [...container.querySelectorAll(`[data-trait="${nom}"]`)].map((p) =>
          p.getAttribute('d')!.startsWith('M0 104C'),
        ),
      ]).toEqual([nom, [true]]);
    expect(container.querySelector('[role="img"]')!.getAttribute('aria-label')).toBe(
      COPY[`${K}.description`],
    );
  });

  it('chaque lumiere prend son propre degrade, meme quand deux dessins sont sur la page', () => {
    const { container } = render(
      <>
        <Schema id="a" lignes={[]} texte="" attributs={{}} carte={3} videoId={null} />
        <Schema id="b" lignes={[]} texte="" attributs={{}} carte={3} videoId={null} />
      </>,
    );
    const ids = [...container.querySelectorAll('radialGradient, linearGradient')].map((g) => g.id);
    expect(ids.length).toBe(4);
    expect(new Set(ids).size).toBe(4);
    const pris = [...container.querySelectorAll<SVGElement>('[data-trait^="entre"]')].map(
      (p) => /#([^)"']+)/.exec(p.style.getPropertyValue('fill'))![1]!,
    );
    expect([...pris].sort()).toEqual([...ids].sort());
  });

  it('ses seuls mots sont les cinq du dessin, dans leur ordre de lecture', () => {
    const { container } = poserLAnalogie();
    const mots = ['ventes', 'vendre', 'produit', 'trois-mois', 'cinq-ans'] as const;
    expect(container.querySelector('[role="img"]')!.textContent).toBe(
      mots.map((m) => COPY[`${K}.${m}`]).join(''),
    );
  });

  it('un rond suit chaque chemin sous la main : le rapide devant a trois mois, derriere apres', () => {
    const { tenirA, lire } = poserLAnalogie();
    for (const t of [0.1, 0.2, 0.33, 0.6, 0.9]) {
      tenirA(t * 100);
      expect(lire('--fx-t')).toBeCloseTo(t, 3);
      expect(lire('--fx-reunions-v')).toBeCloseTo(hauteurA(VENDRE, t) / HAUTEUR, 3);
      expect(lire('--fx-reunions-p')).toBeCloseTo(hauteurA(PRODUIT, t) / HAUTEUR, 3);
      // A height counts from the top: the path ahead has the smaller one.
      expect(lire('--fx-reunions-v') < lire('--fx-reunions-p')).toBe(t < 0.5);
    }
  });

  it('le nom du chemin rapide monte avec lui jusqu a sa crete, et n en redescend jamais', () => {
    const { tenirA, lire } = poserLAnalogie();
    for (const t of [0.05, 0.1, SOMMET, 0.4, 0.7, 1]) {
      tenirA(t * 100);
      expect(lire('--fx-reunions-nom')).toBeCloseTo(
        hauteurA(VENDRE, Math.min(t, SOMMET)) / HAUTEUR,
        3,
      );
    }
  });

  it('rien de ce qui est trace n est hachure, pointille ni droit', () => {
    const { container } = poserLAnalogie();
    const traces = [...container.querySelectorAll('.fx-reunions-trace path')];
    expect(traces.length).toBe(4);
    for (const p of traces) {
      expect(p.hasAttribute('stroke-dasharray')).toBe(false);
      expect(p.getAttribute('d')!.match(/M/g)!.length).toBe(1);
    }
  });

  it('une consigne dit que la regle se tient, hors du dessin', () => {
    const { container } = poserLAnalogie();
    expect(container.querySelector('figcaption')!.textContent).toBe(COPY['schema.tenue.consigne']);
  });

  it('Rejouer le rejoue la ou le mouvement est permis, et n existe pas ailleurs', () => {
    expect(poserLAnalogie().container.querySelector('button')).toBeNull();
    cleanup();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn(() => 1),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const { container, racine } = poserLAnalogie();
    expect(racine.getAttribute('data-joue')).toBe('0');
    const bouton = container.querySelector('button')!;
    expect(bouton.textContent).toBe(COPY['carte.schema.rejouer']);
    fireEvent.click(bouton);
    expect(racine.getAttribute('data-joue')).toBe('1');
  });
});
