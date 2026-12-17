// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DESCRIPTION, LEGENDE, Schema, SIX_GESTES } from './ref-boeing-299';

const ID = 'ref-boeing-299';
const C = 'fx-ref-boeing-299';
function poser() {
  return render(<Schema id={ID} lignes={[]} texte="" attributs={{}} carte={4} videoId={null} />)
    .container;
}
function mouvement(permis: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: !permis && q.includes('reduce'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  if (permis)
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
beforeEach(() => mouvement(false));

function communs(C: string, DESCRIPTION: string, LEGENDE: string) {
  it('son texte alternatif dit ce qu il montre ; la legende est sous le dessin ; aucune image, aucune couleur ecrite', () => {
    const c = poser();
    const svg = c.querySelector(`svg.${C}-dessin`)!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe(DESCRIPTION);
    expect(c.querySelector(`p.${C}-legende`)!.textContent).toBe(LEGENDE);
    expect(
      c.querySelector('svg')!.querySelectorAll('image, img, [fill], [stroke], [style]').length,
    ).toBe(0);
  });

  it('mouvement reduit : le dessin est final, sans Rejouer ; permis : Rejouer le joue', () => {
    let c = poser();
    expect(c.querySelector(`.${C}-jeu`)!.hasAttribute('data-joue')).toBe(false);
    expect(c.querySelectorAll('[data-rejouer] button').length).toBe(0);
    cleanup();
    mouvement(true);
    c = poser();
    expect(c.querySelector(`.${C}-jeu`)!.hasAttribute('data-joue')).toBe(false);
    fireEvent.click(c.querySelector('[data-rejouer] button')!);
    expect(c.querySelector(`.${C}-jeu`)!.getAttribute('data-joue')).toBe('');
  });
}

describe('reference : le Boeing Model 299 et la liste de verification', () => {
  it('les six lignes sont les six gestes de la carte, dans son ordre, chacune avec sa case cochee', () => {
    const c = poser();
    const lignes = [...c.querySelectorAll(`ol.${C}-liste > li.${C}-ligne`)];
    expect(lignes.map((l) => l.textContent)).toEqual([...SIX_GESTES]);
    expect(SIX_GESTES.map((g) => g.split(' ')[0])).toEqual([
      'Situe',
      'Encadre',
      'Note',
      'Note',
      'Cherche',
      'Contrôle',
    ]);
    for (const l of lignes) {
      expect(l.querySelector(`.${C}-boite`)).not.toBeNull();
      expect(l.querySelector(`.${C}-coche`)).not.toBeNull();
      expect(l.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('l avion : quatre moteurs, deux par aile, une silhouette sans un mot', () => {
    const c = poser();
    const x = [...c.querySelectorAll(`.${C}-moteur`)].map(
      (m) => Number(m.getAttribute('x')) + Number(m.getAttribute('width')) / 2,
    );
    expect(x.length).toBe(4);
    expect(x.filter((v) => v < 150).length).toBe(2);
    expect(x.filter((v) => v > 150).length).toBe(2);
    expect(c.querySelectorAll(`svg.${C}-dessin text`).length).toBe(0);
  });

  it('la legende porte le lieu, la date, la cause et la liste qui en est nee', () => {
    for (const f of [
      'Wright Field',
      '30 octobre 1935',
      'Boeing Model 299',
      'verrouillée',
      'mémoire humaine',
      'listes de vérification',
    ])
      expect(LEGENDE).toContain(f);
  });

  communs(C, DESCRIPTION, LEGENDE);
});
