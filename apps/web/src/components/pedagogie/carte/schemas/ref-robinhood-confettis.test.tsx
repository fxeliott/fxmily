// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BOUTON, CHUTE, CONFETTIS, DESCRIPTION, LEGENDE, Schema } from './ref-robinhood-confettis';

const ID = 'ref-robinhood-confettis';
const C = 'fx-ref-robinhood-confettis';

function poser() {
  return render(<Schema id={ID} lignes={[]} texte="" attributs={{}} carte={1} videoId={null} />)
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

describe('reference : les confettis de Robinhood', () => {
  it('au repos tout est la : le telephone, le bouton Acheter seul mot dessine, les 36 confettis', () => {
    const c = poser();
    expect(c.querySelector('svg')!.textContent).toBe('Acheter');
    expect(CONFETTIS.length).toBe(36);
    expect(c.querySelectorAll(`.${C}-piece`).length).toBe(36);
    for (const part of ['coque', 'ecran', 'bouton', 'cours'])
      expect(c.querySelectorAll(`.${C}-${part}`).length).toBe(1);
  });

  it('chaque confetti part du centre du bouton, monte, puis retombe dans le dessin', () => {
    for (const p of CONFETTIS) {
      expect([p.x + p.dx, p.y + p.dy - CHUTE]).toEqual([BOUTON.x, BOUTON.y]);
      expect(p.x >= 0 && p.x <= 300 && p.y >= 0 && p.y <= 260).toBe(true);
      expect(p.y).toBeLessThan(BOUTON.y + CHUTE + 1);
    }
    const saut = poser().querySelector<SVGGElement>(`.${C}-saut`)!;
    expect(saut.style.getPropertyValue('--fx-ref-dx')).toBe(`${CONFETTIS[0]!.dx}px`);
    expect(saut.style.getPropertyValue('--fx-ref-dy')).toBe(`${CONFETTIS[0]!.dy}px`);
  });

  it('son texte alternatif dit ce qu il montre ; la legende est sous le dessin, mot pour mot', () => {
    const c = poser();
    const svg = c.querySelector(`svg.${C}-dessin`)!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe(DESCRIPTION);
    for (const mot of ['téléphone', 'Acheter', 'confettis', "s'éteint"])
      expect(DESCRIPTION).toContain(mot);
    expect(c.querySelector(`p.${C}-legende`)!.textContent).toBe(LEGENDE);
    expect(c.querySelector('figure')!.getAttribute('data-schema')).toBe(ID);
  });

  it('le courtier est nomme dans la legende, date ; jamais dessine, aucune image, aucune couleur ecrite', () => {
    for (const f of ['Robinhood', 'Massachusetts', 'décembre 2020', '31 mars 2021'])
      expect(LEGENDE).toContain(f);
    const c = poser();
    expect(c.querySelector('svg')!.textContent).not.toContain('Robinhood');
    expect(c.querySelectorAll('image, img').length).toBe(0);
    expect(c.querySelectorAll('[fill], [stroke], [color]').length).toBe(0);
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
});
