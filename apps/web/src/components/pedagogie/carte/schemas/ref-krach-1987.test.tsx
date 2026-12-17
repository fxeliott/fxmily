// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CLOTURES, DESCRIPTION, LEGENDE, LUNDI, Schema, SOMMET, xDe, yDe } from './ref-krach-1987';

const ID = 'ref-krach-1987';
const C = 'fx-ref-krach-1987';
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
const lire = (e: Element) =>
  e
    .getAttribute('points')!
    .split(' ')
    .map((p) => p.split(',').map(Number));
const mots = (c: Element, sel: string) => [...c.querySelectorAll(sel)].map((t) => t.textContent);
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

describe('reference : le krach de 1987, sa poussee puis sa correction', () => {
  it('les neuf clotures sont dessinees une par seance, dans l ordre, sans trou entre les trois traits', () => {
    const c = poser();
    const [avant, poussee, correction] = ['avant', 'poussee', 'correction'].map((p) =>
      lire(c.querySelector(`.${C}-${p} .${C}-courbe`)!),
    );
    expect(avant!.at(-1)).toEqual(poussee![0]);
    expect(poussee!.at(-1)).toEqual(correction![0]);
    expect([...avant!, ...poussee!.slice(1), ...correction!.slice(1)]).toEqual(
      CLOTURES.map((v, k) => [xDe(k), yDe(v)]),
    );
    expect(avant!.length - 1).toBe(LUNDI);
    expect(avant!.length + poussee!.length - 2).toBe(SOMMET);
    expect(c.querySelectorAll(`.${C}-point`).length).toBe(CLOTURES.length);
    expect(mots(c, 'svg text')).toEqual(['14 oct.', '19 oct.', '21 oct.', '26 oct.']);
  });

  it('les chiffres publics : 508 points et 22,6 % le 19, 57 % repris en deux seances, puis une correction sous le sommet', () => {
    const veille = CLOTURES[2];
    const lundi = CLOTURES[3];
    const sommet = CLOTURES[5];
    expect(Math.round(veille - lundi)).toBe(508);
    expect((((veille - lundi) / veille) * 100).toFixed(1)).toBe('22.6');
    expect(Math.round(((sommet - lundi) / (veille - lundi)) * 100)).toBe(57);
    expect(SOMMET - LUNDI).toBe(2);
    for (const v of CLOTURES.slice(SOMMET + 1)) expect(v).toBeLessThan(sommet);
    expect(Math.max(...CLOTURES.map((v) => yDe(v)))).toBe(yDe(lundi));
    expect(yDe(lundi)).toBeLessThan(190);
  });

  it('la legende porte la date, la chute, la part reprise et la correction, jamais un rebond promis', () => {
    for (const f of [
      '19 octobre',
      '508 points',
      '22,6 %',
      '57 %',
      'correction',
      '26 octobre',
      '1987',
    ])
      expect(LEGENDE).toContain(f);
    expect(LEGENDE).not.toMatch(/remonte|rebond|toujours/i);
    expect(mots(poser(), `.${C}-cles li`)).toEqual([
      "La chute jusqu'au 19",
      'La poussée, 20 et 21',
      'Sa correction, du 22 au 26',
    ]);
  });

  communs(C, DESCRIPTION, LEGENDE);
});
