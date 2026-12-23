// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { bougieA, PRIX } from '@/lib/pedagogie/gravure/une-bougie';

import { Schema } from './une-bougie';

/** Fictive lines: four names, in the order of the hour. */
const LIGNES = ['Debut : un.', 'Creux : deux.', 'Sommet : trois.', 'Fin : quatre.'];
const dessin = (lignes: readonly string[] = LIGNES) => (
  <Schema id="une-bougie" lignes={lignes} texte="" attributs={{}} carte={1} videoId={null} />
);
function poser(lignes?: readonly string[]) {
  const { container } = render(dessin(lignes));
  const tous = (s: string) => [...container.querySelectorAll<HTMLElement>(s)];
  return {
    container,
    tous,
    tenirA: (t: number) =>
      fireEvent.input(container.querySelector('input[type="range"]')!, {
        target: { value: String(t * 100) },
      }),
    bougie: () => container.querySelector('.fx-une-bougie > svg')!,
    aVenir: () => [...new Set(tous('[data-prix][data-a-venir]').map((e) => e.dataset['prix']))],
  };
}
const pct = (v: number) => `${v}%`;

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('une bougie se fabrique sous le doigt', () => {
  it('au repos et sur le serveur : l heure est finie, la bougie entiere, ses quatre noms dans l ordre', () => {
    for (const html of [renderToStaticMarkup(dessin()), poser().container.innerHTML]) {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      expect([...doc.querySelectorAll('.fx-une-mot')].map((e) => e.textContent)).toEqual([
        'Debut',
        'Creux',
        'Sommet',
        'Fin',
      ]);
      expect(doc.querySelectorAll('[data-a-venir]')).toHaveLength(0);
      expect(doc.querySelector('.fx-une-bougie > svg')!.getAttribute('data-bougie')).toBe('hausse');
      const meche = doc.querySelector('.fx-une-bougie line')!;
      expect([meche.getAttribute('y1'), meche.getAttribute('y2')]).toEqual([
        pct(PRIX.haut.y),
        pct(PRIX.bas.y),
      ]);
    }
  });

  it('chaque prix a son fil a la meme hauteur des deux cotes, jusqu a son nom', () => {
    const d = poser();
    for (const [nom, { y }] of Object.entries(PRIX)) {
      const pieces = d.tous(`[data-prix="${nom}"]`);
      expect(pieces).toHaveLength(3);
      for (const p of pieces) expect(Number.parseFloat(p.style.top)).toBe(y);
    }
  });

  it('a mi-heure, le plus bas est connu, le plus haut et la fin pas encore ; la bougie suit le prix', () => {
    const d = poser();
    d.tenirA(0.4);
    expect(d.aVenir()).toEqual(['haut', 'cloture']);
    const b = bougieA(0.4);
    const corps = d.bougie().querySelector('rect')!;
    expect(Number.parseFloat(corps.getAttribute('height')!)).toBeCloseTo(
      Math.abs(b.ferme - b.ouvre),
      1,
    );
    d.tenirA(1);
    expect(d.aVenir()).toEqual([]);
  });

  it('sous son ouverture elle est de l autre couleur, et la reprend en repassant au-dessus', () => {
    const d = poser();
    d.tenirA(PRIX.bas.t);
    expect(d.bougie().getAttribute('data-bougie')).toBe('baisse');
    d.tenirA(PRIX.haut.t);
    expect(d.bougie().getAttribute('data-bougie')).toBe('hausse');
  });

  it('cache au lecteur d ecran, qui lit les quatre lignes ; un bloc sans quatre noms n est pas dessine', () => {
    const d = poser();
    for (const s of ['.fx-une-marche', '.fx-une-bougie'])
      expect(d.container.querySelector(s)!.getAttribute('aria-hidden')).toBe('true');
    expect(d.tous('.fx-pf-phrases > li').map((e) => e.textContent!.replace(/\s/g, ' '))).toEqual(
      LIGNES,
    );
    cleanup();
    for (const mauvais of [LIGNES.slice(1), [...LIGNES.slice(1), 'sans nom']])
      expect(poser(mauvais).container.querySelector('.fx-une-scene')).toBeNull();
  });
});
