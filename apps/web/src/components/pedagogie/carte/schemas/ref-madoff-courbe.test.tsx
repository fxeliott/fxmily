// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DESCRIPTION, LEGENDE, MARCHE, MOIS, PERTES, REGULIERE, Schema } from './ref-madoff-courbe';

const ID = 'ref-madoff-courbe';
const C = 'fx-ref-madoff-courbe';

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
const baisses = (v: readonly number[]) => v.slice(1).filter((x, i) => x < v[i]!).length;
const pireRecul = (v: readonly number[]) => {
  let haut = v[0]!;
  let pire = 0;
  for (const x of v) {
    haut = Math.max(haut, x);
    pire = Math.max(pire, 1 - x / haut);
  }
  return pire;
};
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
beforeEach(() => mouvement(false));

describe('reference : la courbe de Madoff', () => {
  it('87 mois ; 3 mois perdants pour la courbe trop reguliere, 28 pour le marche (le compte public)', () => {
    expect([REGULIERE.length, MARCHE.length]).toEqual([MOIS + 1, MOIS + 1]);
    expect(MOIS).toBe(87);
    expect([baisses(REGULIERE), baisses(MARCHE)]).toEqual([3, 28]);
    expect(PERTES).toEqual({ reguliere: 3, marche: 28 });
  });

  it('la reguliere ne recule jamais de 1 % ; le marche connait de vraies baisses', () => {
    expect(pireRecul(REGULIERE)).toBeLessThan(0.01);
    expect(pireRecul(MARCHE)).toBeGreaterThan(0.05);
  });

  it('les deux courbes sont dessinees mois par mois ; aucun chiffre, aucune annee, et jamais Fxmily', () => {
    const c = poser();
    for (const part of ['reguliere', 'marche'])
      expect(c.querySelector(`.${C}-${part}`)!.getAttribute('points')!.split(' ').length).toBe(
        MOIS + 1,
      );
    expect(c.querySelector('svg')!.textContent).toBe('');
    expect(c.textContent!.toLowerCase()).not.toContain('fxmily');
    expect(c.querySelector('svg')!.querySelectorAll('image, img, [fill], [stroke]').length).toBe(0);
  });

  it('son texte alternatif dit ce qu il montre ; la legende, mot pour mot, datee', () => {
    const c = poser();
    const svg = c.querySelector(`svg.${C}-dessin`)!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe(DESCRIPTION);
    expect(c.querySelector(`p.${C}-legende`)!.textContent).toBe(LEGENDE);
    for (const f of ['Bernard Madoff', 'SEC', '2000', 'Harry Markopolos'])
      expect(LEGENDE).toContain(f);
  });

  it('mouvement reduit : le dessin est final, sans Rejouer ; permis : Rejouer le joue', () => {
    let c = poser();
    expect(c.querySelector(`.${C}-jeu`)!.hasAttribute('data-joue')).toBe(false);
    expect(c.querySelectorAll('[data-rejouer] button').length).toBe(0);
    cleanup();
    mouvement(true);
    c = poser();
    fireEvent.click(c.querySelector('[data-rejouer] button')!);
    expect(c.querySelector(`.${C}-jeu`)!.getAttribute('data-joue')).toBe('');
  });
});
